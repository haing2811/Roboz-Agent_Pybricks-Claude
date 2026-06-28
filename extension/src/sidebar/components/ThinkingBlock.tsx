import React from 'react';

/** Format ms → "Xs" or "Xm Ys" */
function formatElapsed(ms: number): string {
  if (ms < 1000) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/** Format token estimate (chars / 4) → "Xk" or "X" */
function formatTokens(chars: number): string {
  const tok = Math.round(chars / 4);
  if (tok >= 1000) return `${(tok / 1000).toFixed(1)}k`;
  return String(tok);
}

/**
 * Streaming indicator — rendered inside the assistant turn while the AI is thinking.
 * Shows: "Thinking" (bouncing) + 3 bouncing dots + live elapsed time.
 */
export const ThinkingIndicator: React.FC<{ elapsedMs: number }> = ({ elapsedMs }) => (
  <div className="thinking-indicator">
    <span className="thinking-indicator__label">Thinking</span>
    <span className="thinking-dots">
      <span className="thinking-dot bounce-dot-1" />
      <span className="thinking-dot bounce-dot-2" />
      <span className="thinking-dot bounce-dot-3" />
    </span>
    <span className="thinking-indicator__meta">{formatElapsed(elapsedMs)}</span>
  </div>
);

/**
 * Final stats line — appended to the end of a completed assistant message
 * when it had any content (prose or tool output).
 * Shown in orange, italicized, slightly dimmed.
 */
export const ThinkingFinal: React.FC<{ elapsedMs: number; tokenCount: number }> = ({
  elapsedMs, tokenCount,
}) => (
  <div className="thinking-final">
    ·&nbsp;{formatElapsed(elapsedMs)}
    &nbsp;·&nbsp;↓
    &nbsp;{formatTokens(tokenCount * 4)} tokens
  </div>
);

/**
 * Collapsed reasoning block (shown when reasoning trace is explicitly surfaced).
 */
export const ThinkingBlock: React.FC<{ content: string; duration?: number }> = ({ content, duration }) => (
  <div className="reasoning-block">
    {content}
    {duration !== undefined && (
      <div className="thinking-summary">Thinking·· {formatElapsed(duration * 1000)}</div>
    )}
  </div>
);