import React, { useEffect, useRef } from 'react';
import { highlightPython, looksLikePython } from '../utils/highlight';

interface CodeBlockProps {
  code: string;
  language?: string;
}

// Global registry so copy buttons don't need data-code attributes on the button itself.
// This avoids HTML-attribute escaping issues (quotes, newlines breaking the attribute).
const codeByIndex = new Map<number, string>();
let _copyIdx = 0;

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const [copied, setCopied] = React.useState(false);
  const codeBodyRef = useRef<HTMLPreElement>(null);
  const myIdx = useRef(_copyIdx++);

  // Populate registry on mount / code change
  useEffect(() => {
    codeByIndex.set(myIdx.current, code);
    return () => { codeByIndex.delete(myIdx.current); };
  }, [code]);

  // Use document-level event delegation for reliable copy in iframe context
  useEffect(() => {
    const handleCopyClick = async (e: MouseEvent) => {
      const btn = (e.target as Element).closest('.code-copy-btn');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();

      const idx = Number(btn.getAttribute('data-code-index') ?? 'NaN');
      const text = codeByIndex.get(idx);
      if (!text) return;

      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        // Fallback: select text in code body
        const sel = window.getSelection();
        const range = document.createRange();
        if (codeBodyRef.current) {
          range.selectNodeContents(codeBodyRef.current);
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      }
    };
    document.addEventListener('click', handleCopyClick, true);
    return () => document.removeEventListener('click', handleCopyClick, true);
  }, []);

  const lang = language || 'code';
  const isPy = looksLikePython(code) || lang === 'python' || lang === 'py' || lang === '';
  const lineCount = code.split('\n').length;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1);

  return (
    <div className="code-block">
      {/* ── Header bar ── */}
      <div className="code-block-header">
        <div className="code-block-header-left">
          <span className="code-block-lang">{lang}</span>
          <span className="code-block-lines">{lineCount} lines</span>
        </div>
        <button
          className={`code-copy-btn${copied ? ' code-copy-btn--copied' : ''}`}
          data-code-index={myIdx.current}
          title="Copy raw code"
        >
          {copied ? '✓ copied' : 'copy'}
        </button>
      </div>

      {/* ── Code body with line numbers ── */}
      <div className="code-block-scroll">
        <div className="code-block-gutter">
          {lineNumbers.map((n) => (
            <div key={n} className="code-line-num">{n}</div>
          ))}
        </div>
        <div className="code-block-body">
          <pre className="code-pre" ref={codeBodyRef}>
            <code>
              {isPy ? highlightPython(code) : code}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
};