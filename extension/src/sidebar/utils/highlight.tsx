/**
 * Python / MicroPython syntax highlighter.
 * Line-by-line tokenizer — processes comment first (consumes rest of line),
 * then strings, then keywords/builtins as whole-words, then numbers.
 * Preserves all whitespace and punctuation between tokens (Rule 1)
 * and uses word-boundary-aware matching (Rule 2).
 */

import React from 'react';

// ── Token type → CSS class ────────────────────────────────────────────────────
// Colors: kw=purple #b07ec0, fn=tan #d4b870, builtin=blue #7aaccf,
//          str=green #8fa870, num=orange #c4986a, cmt=gray #5a5850,
//          pb=class/tan #d4b870, cnst=number/orange #c4986a
const TOKEN_CLASS: Record<string, string> = {
  kw:     'tok-kw',
  fn:     'tok-fn',
  builtin:'tok-builtin',
  str:    'tok-str',
  num:    'tok-num',
  cmt:    'tok-cmt',
  dec:    'tok-dec',
  par:    'tok-par',
  pb:     'tok-fn',       // Pybricks classes (Motor, PrimeHub…) → tan
  cnst:   'tok-num',       // Pybricks constants (Port.A, Color.RED…) → orange
};

// ── Keyword / built-in sets ────────────────────────────────────────────────────
const PY_KW = new Set([
  'def', 'import', 'from', 'return', 'global', 'if', 'else', 'elif',
  'for', 'while', 'True', 'False', 'None', 'not', 'and', 'or', 'in',
  'class', 'pass', 'break', 'continue', 'lambda', 'with', 'as',
  'try', 'except', 'finally', 'raise', 'assert', 'yield', 'del',
  'is', 'elif', 'pass', 'lambda', 'await', 'async',
]);

const PY_BUILTIN = new Set([
  'print', 'range', 'len', 'int', 'str', 'float', 'list', 'dict',
  'tuple', 'set', 'type', 'isinstance', 'enumerate', 'zip', 'map',
  'filter', 'abs', 'round', 'min', 'max', 'sum', 'sorted', 'reversed',
  'open', 'input', 'repr', 'hasattr', 'getattr', 'setattr', 'delattr',
  'hash', 'id', 'callable', 'iter', 'next', 'slice', 'format',
  'bool', 'bytes', 'bytearray', 'memoryview', 'property', 'staticmethod',
  'classmethod', 'super', 'compile', 'eval', 'exec', 'globals', 'locals',
  'vars', 'dir', 'help', '__import__',
  // MicroPython / Pybricks built-ins
  'wait', 'stop', 'sleep', 'RunningSum',
]);

// ── Pybricks class names (rendered tan/gold, like function names) ─────────────
const PYBricks_CLASS = new Set([
  // Hubs
  'PrimeHub', 'InventorHub', 'TechnicHub', 'EssentialHub', 'SPIKEHub',
  'PrimeHubL', 'MoveHub', 'CityHub', 'Hub',
  // Motors & actuators
  'Motor', 'TrainMotor', 'DCMotor', 'ServoMotor',
  // Sensors
  'ColorSensor', 'UltrasonicSensor', 'ForceSensor', 'TiltSensor',
  'GyroSensor', 'InfraredSensor', 'SoundSensor', 'LightSensor',
  // Drive bases
  'DriveBase', 'TankBot',
  // Utilities
  'SoundFile', 'Button', 'Stop', 'Hold', 'Coast',
  'Direction', 'Axis', 'Port', 'Color', 'Alignment', 'Side',
  // Vision
  'VisionSensor',
  // Math / control
  'PIDController', 'RunningSum',
  // IMU
  'IMU', 'Imu',
]);

// ── Pybricks dot-constants — Port.A, Color.RED, Button.CENTER, etc. ──────────
const PYBRICKS_CONSTANT_RE = /^([A-Z][a-zA-Z0-9]+)\.([A-Z_][A-Z_0-9]+)/g;
// Matches e.g. Port.A, Color.RED, Button.BLUETOOTH, Direction.CLOCKWISE,
// Stop.HOLD, Axis.X, Alignment.CENTER, Side.LEFT

// ── String prefix detection ───────────────────────────────────────────────────
// Matches triple-quoted strings first, then single/double quoted
const STRING_PAT = /^(?:'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>');
}

interface Token {
  type: string;
  value: string;
}

/**
 * Collect all regex matches on a line, sorted by match index (left-to-right),
 * with a type label.  Each entry: { idx: matchStart, length: matchLength, type, text }
 */
interface MatchEntry {
  idx: number;      // match.start()
  length: number;  // match[0].length
  type: string;
  text: string;    // copy of match[0]
}

function collectMatches(line: string): MatchEntry[] {
  const hits: MatchEntry[] = [];

  // Comment — one match, consumes everything to end of line
  const cmt = line.match(/^#.*/);
  if (cmt) {
    hits.push({ idx: 0, length: cmt[0].length, type: 'cmt', text: cmt[0] });
    return hits;
  }

  // Decorator
  for (const m of line.matchAll(/^@\w+/gm)) {
    hits.push({ idx: m.index!, length: m[0].length, type: 'dec', text: m[0] });
  }

  // String
  for (const m of line.matchAll(STRING_PAT)) {
    hits.push({ idx: m.index!, length: m[0].length, type: 'str', text: m[0] });
  }

  // Pybricks dot-constant: Port.A, Color.RED, Button.CENTER, etc.
  for (const m of line.matchAll(PYBRICKS_CONSTANT_RE)) {
    hits.push({ idx: m.index!, length: m[0].length, type: 'cnst', text: m[0] });
  }

  // async def / def — must use \b on the left so "predefine" doesn't
  // accidentally yield a match, and \b on the right so "x for y" stays clean.
  // Track positions consumed so the word-boundary loop below skips them.
  const consumedPositions = new Set<number>();

  for (const m of line.matchAll(/\basync\s+def\s+(\w+)\b|\bdef\s+(\w+)\b/g)) {
    if (m[1] !== undefined) {
      // async def foo — group(1) = "foo"
      const fn = m[1];
      const matchStart = m.index!;
      const asyncKwIdx = matchStart;                         // start of "async"
      const defStart = matchStart + m[0].indexOf('def');     // start of "def"
      // Any text before 'async' → plain (e.g. leading whitespace)
      if (asyncKwIdx > matchStart) {
        hits.push({ idx: matchStart, length: asyncKwIdx - matchStart, type: 'plain', text: line.slice(matchStart, asyncKwIdx) });
      }
      hits.push({ idx: asyncKwIdx, length: 5, type: 'kw', text: 'async' });
      hits.push({ idx: defStart, length: 3, type: 'kw', text: 'def' });
      hits.push({ idx: defStart + 4, length: fn.length, type: 'fn', text: fn });
      // Mark ALL positions of this match as consumed so word-loop skips them
      for (let p = m.index!; p < m.index! + m[0].length; p++) {
        consumedPositions.add(p);
      }
    } else if (m[2] !== undefined) {
      // plain def foo — group(2) = "foo"
      const matchStart = m.index!;
      const kwText = m[0].slice(0, m[0].length - m[2].length); // "def " (3+space)
      const fn = m[2];
      hits.push({ idx: matchStart, length: kwText.length, type: 'kw', text: kwText });
      hits.push({ idx: matchStart + kwText.length, length: fn.length, type: 'fn', text: fn });
      for (let p = m.index!; p < m.index! + m[0].length; p++) {
        consumedPositions.add(p);
      }
    }
  }

  // Keyword or built-in or Pybricks class — word-boundary match on both sides
  // Skips anything already consumed by the async/def regex above.
  for (const m of line.matchAll(/\b\w+\b/g)) {
    // Skip positions already handled by the async/def handler above
    if (consumedPositions.has(m.index!)) continue;

    const w = m[0];
    if (PY_KW.has(w)) {
      hits.push({ idx: m.index!, length: w.length, type: 'kw', text: w });
    } else if (PY_BUILTIN.has(w)) {
      hits.push({ idx: m.index!, length: w.length, type: 'builtin', text: w });
    } else if (PYBricks_CLASS.has(w)) {
      hits.push({ idx: m.index!, length: w.length, type: 'pb', text: w });
    }
    // else: not a keyword / built-in / class — skip, it becomes plain text
  }

  // Number: integer or float
  for (const m of line.matchAll(/\d+\.?\d*/g)) {
    if (/^\d+\.?\d*$/.test(m[0]) && m[0].length > 0) {
      hits.push({ idx: m.index!, length: m[0].length, type: 'num', text: m[0] });
    }
  }

  // Parens: ( ) [ ] { } — individual single-char tokens
  for (const m of line.matchAll(/[()[\]{}]/g)) {
    hits.push({ idx: m.index!, length: 1, type: 'par', text: m[0] });
  }

  // Sort by index (already in left-to-right order from matchAll, but sort for safety)
  hits.sort((a, b) => a.idx - b.idx);
  return hits;
}

function tokenizeLine(line: string): Token[] {
  // Handle empty comment-only lines (comment matcher already consumed everything)
  const cmt = line.match(/^#.*/);
  if (cmt) return [{ type: 'cmt', value: cmt[0] }];

  const hits = collectMatches(line);
  const tokens: Token[] = [];
  let cursor = 0;

  // Group hits that share the same start index (e.g. async/def/fn from same match)
  // so we emit them consecutively without inserting spurious plain text between them.
  let i = 0;
  while (i < hits.length) {
    const startIdx = hits[i].idx;
    // Emit any plain text before this group
    if (cursor < startIdx) {
      const plain = line.slice(cursor, startIdx);
      if (plain) tokens.push({ type: 'plain', value: plain });
    }

    // Emit all hits at this same start index (no gap, no plain text between them)
    while (i < hits.length && hits[i].idx === startIdx) {
      tokens.push({ type: hits[i].type, value: hits[i].text });
      cursor = hits[i].idx + hits[i].length;
      i++;
    }
  }

  // Tail: any text after the last match
  if (cursor < line.length) {
    tokens.push({ type: 'plain', value: line.slice(cursor) });
  }

  return tokens;
}

/**
 * Tokenize one line of Python code → JSX spans with token-color CSS classes.
 */
export function tokenizePythonLine(line: string): React.ReactNode {
  if (!line) return null;

  if (line.trim() === '') {
    return React.createElement(React.Fragment, { key: 'empty' }, line);
  }

  const tokens = tokenizeLine(line);
  return React.createElement(
    React.Fragment,
    null,
    ...tokens.map((tok, idx) => {
      const cls = TOKEN_CLASS[tok.type];
      const escaped = escapeHtml(tok.value);
      if (!cls) return React.createElement('span', { key: idx }, escaped);
      return React.createElement('span', { className: cls, key: idx }, escaped);
    })
  );
}

/**
 * Apply Python syntax highlighting to every line of a code block.
 * Returns a flat JSX element suitable for use inside <code>.
 */
export function highlightPython(code: string): React.ReactNode {
  const lines = code.split('\n');
  return React.createElement(
    React.Fragment,
    null,
    ...lines.map((line, i) =>
      React.createElement(React.Fragment, { key: i },
        tokenizePythonLine(line),
        i < lines.length - 1 ? '\n' : ''
      )
    )
  );
}

/**
 * Heuristic: does this code look like Python?
 */
export function looksLikePython(code: string): boolean {
  const patterns = [
    /\bdef\s+\w+\s*\(/,
    /\bimport\s+\w+/,
    /\bprint\s*\(/,
    /\bif\s+.*:/,
    /\bfor\s+\w+\s+in\s+/,
    /:\s*$/m,
    /^\s+(def |class |return |if |for |while |#)/m,
  ];
  return patterns.some(p => p.test(code));
}