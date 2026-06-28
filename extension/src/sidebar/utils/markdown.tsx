/**
 * Custom lightweight markdown parser — no npm packages required.
 * Processes content in this order:
 *   1. Fenced code blocks  (greedy, consumed first)
 *   2. Inline code         (`...`)
 *   3. Bold                (**...** or __...__)
 *   4. Italic              (*...* or _..._)
 *   5. Bullet lists        (- item or * item)
 *   6. Numbered lists      (1. item, 2. item …)
 *   7. Headings            (## … or ### …)
 *   8. Paragraphs          (everything else, blank lines separate)
 */

import React from 'react';
import { CodeBlock } from '../components/CodeBlock';

type ReactNode = React.ReactNode;

// ASCII-safe sentinels (avoid Unicode brackets confusing TS lexer)
// Always use ** for bold and * for italic — never use underscore variants.
// Underscore markdown conflicts with Python identifiers (Gyro_Deg, motorL, etc.)
const S = {
  BOLD:       '__BOLD_S__',
  BOLD_END:   '__BOLD_E__',
  ITALIC:     '__ITALIC_S__',
  ITALIC_END: '__ITALIC_E__',
  CODE:       '__CODE_S__',
  CODE_END:   '__CODE_E__',
};

// ── Inline pattern helpers ─────────────────────────────────────────────────────

function parseInline(text: string): ReactNode {
  // IMPORTANT: only use ** for bold and * for italic.
  // Never use _underscore_ — it conflicts with Python identifiers like Gyro_Deg, motorL, etc.
  // Pass 1: bold — **text** only (skip __text__ since it also risks matching Python dunder vars)
  text = text.replace(/\*\*(.+?)\*\*/g, `${S.BOLD}$1${S.BOLD_END}`);
  // Pass 2: italic — *text* only (never _text_)
  text = text.replace(/\*(.+?)\*/g, `${S.ITALIC}$1${S.ITALIC_END}`);
  // Pass 3: inline code
  text = text.replace(/`([^`]+)`/g, `${S.CODE}$1${S.CODE_END}`);

  // Split on sentinels and rebuild React tree
  const parts = text.split(
    new RegExp(
      `${S.BOLD}|${S.BOLD_END}|${S.ITALIC}|${S.ITALIC_END}|${S.CODE}|${S.CODE_END}`,
      'g'
    )
  );

  let bold = false;
  let italic = false;
  let code = false;
  const stack: ReactNode[] = [];

  for (const part of parts) {
    switch (part) {
      case S.BOLD:       bold   = true;                             break;
      case S.BOLD_END:   bold   = false;                            break;
      case S.ITALIC:     italic = true;                             break;
      case S.ITALIC_END: italic = false;                            break;
      case S.CODE:       code   = true;                             break;
      case S.CODE_END:   code   = false;                            break;
      case '':          break;
      default: {
        let node: ReactNode = part;
        if (code)             node = React.createElement('code', { className: 'inline-code' }, node);
        else if (bold && italic) node = React.createElement('strong', null, React.createElement('em', null, node));
        else if (bold)            node = React.createElement('strong', null, node);
        else if (italic)          node = React.createElement('em', null, node);
        stack.push(node);
      }
    }
  }

  return React.createElement(React.Fragment, null, ...stack);
}

// ── Copy button (inside fenced code block) ────────────────────────────────────

// CopyButton removed — handled by CodeBlock component with document-level delegation.

// ── Fenced code block renderer ─────────────────────────────────────────────────

function renderCodeBlock(code: string, lang: string, idx: number): ReactNode {
  return React.createElement(CodeBlock, {
    key: `cb-${idx}-${lang}-${code.length}`,
    code,
    language: lang,
  });
}

// ── Main parse function ────────────────────────────────────────────────────────

/**
 * Parse markdown string into an array of React nodes.
 */
export function parseMarkdown(content: string, isStreaming = false): ReactNode[] {
  if (!content) return [];

  const nodes: ReactNode[] = [];
  const lines = content.split('\n');
  let i = 0;

  // ── Parse in order: code blocks → hr → table → heading → ul → ol → blank → paragraph
  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') { i++; continue; }

    // Fenced code block
    if (line.startsWith('```')) {
      const rawLang = line.slice(3).trim();
      const lang = rawLang.split(/\s+/)[0]; // strip "copy" or trailing words
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(renderCodeBlock(codeLines.join('\n'), lang, i));
      i++; // skip closing ```
      continue;
    }

    // Horizontal rule
    if (line.match(/^-{3,}$/) || line.match(/^\*{3,}$/)) {
      nodes.push(React.createElement('hr', { className: 'prose-hr', key: `hr-${i}` }));
      i++;
      continue;
    }

    // Markdown table (line contains | and next line is separator |---|)
    if (line.includes('|') && i + 1 < lines.length && lines[i + 1].match(/^\s*\|?[\s\-:]+\|/)) {
      const headers = line.split('|').map(s => s.trim()).filter((s, idx, arr) =>
        !(idx === 0 && s === '') && !(idx === arr.length - 1 && s === '')
      );
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|')) {
        const cells = lines[i].split('|').map(s => s.trim()).filter((s, idx, arr) =>
          !(idx === 0 && s === '') && !(idx === arr.length - 1 && s === '')
        );
        rows.push(cells);
        i++;
      }
      nodes.push(
        React.createElement('div', { className: 'md-table-wrap', key: `tbl-${i}` },
          React.createElement('table', { className: 'md-table' },
            React.createElement('thead', null,
              React.createElement('tr', null,
                ...headers.map((h, j) =>
                  React.createElement('th', { key: j }, parseInline(h))
                )
              )
            ),
            React.createElement('tbody', null,
              ...rows.map((row, ri) =>
                React.createElement('tr', { key: ri },
                  ...row.map((cell, ci) =>
                    React.createElement('td', { key: ci }, parseInline(cell))
                  )
                )
              )
            )
          )
        )
      );
      continue;
    }

    // Headings ## or ###
    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (headingMatch) {
      const hashes = headingMatch[1].length;
      const text   = headingMatch[2].trim();
      const tag    = hashes === 1 ? 'h3' : hashes === 2 ? 'h4' : 'h5';
      const cls    = hashes === 1 ? 'prose-h3' : hashes === 2 ? 'prose-h4' : 'prose-h5';
      nodes.push(React.createElement(tag, { className: cls, key: i }, parseInline(text)));
      i++;
      continue;
    }

    // Bullet list
    if (line.match(/^[-*]\s+/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^[-*]\s+/)) {
        items.push(lines[i].replace(/^[-*]\s+/, ''));
        i++;
      }
      nodes.push(
        React.createElement(
          'ul',
          { className: 'prose-ul', key: `ul-${i}` },
          items.map((item, j) =>
            React.createElement('li', { key: j }, parseInline(item))
          )
        )
      );
      continue;
    }

    // Numbered list
    if (line.match(/^\d+\.\s+/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^\d+\.\s+/)) {
        items.push(lines[i].replace(/^\d+\.\s+/, ''));
        i++;
      }
      nodes.push(
        React.createElement(
          'ol',
          { className: 'prose-ol', key: `ol-${i}` },
          items.map((item, j) =>
            React.createElement('li', { key: j }, parseInline(item))
          )
        )
      );
      continue;
    }

    // Paragraph — accumulate consecutive non-blank lines
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].match(/^#{1,3}\s/) &&
      !lines[i].match(/^[-*]\s/) &&
      !lines[i].match(/^\d+\.\s/) &&
      !lines[i].match(/^```/) &&
      !lines[i].match(/^-{3,}$/) &&
      !lines[i].match(/^\*{3,}$/)
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      // Use React.Fragment with br separators for multi-line paragraphs
      const paraContent = paraLines.flatMap((pl, j) =>
        j === 0 ? [parseInline(pl.trim())] : [React.createElement('br', { key: `br-${j}` }), parseInline(pl.trim())]
      );
      nodes.push(React.createElement('p', { className: 'prose-p', key: `p-${i}` }, ...paraContent));
    }
  }

  if (isStreaming) {
    nodes.push(React.createElement('span', { className: 'streaming-cursor', key: '__cursor__' }));
  }

  return nodes;
}