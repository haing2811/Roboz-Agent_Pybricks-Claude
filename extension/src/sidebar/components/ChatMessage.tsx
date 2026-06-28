import React, { useState } from 'react';
import { ThinkingIndicator, ThinkingFinal } from './ThinkingBlock';
import { AssistantProse } from './AssistantProse';

interface ChatMessageProps {
  reasoning?: string;
  content?: string;
  isStreaming?: boolean;
  isLast?: boolean;
  elapsedMs?: number;
  tokenCount?: number;
}

/**
 * Assistant turn rendering with:
 *   - Streaming: bounce-dot thinking indicator
 *   - Done (reasoning): collapsible block (click "Thinking" to expand)
 *   - Done (content): AssistantProse markdown rendering
 *   - Final stats (last message only): timing + token count
 */
export const ChatMessage: React.FC<ChatMessageProps> = ({
  reasoning,
  content,
  isStreaming,
  isLast,
  elapsedMs = 0,
  tokenCount = 0,
}) => {
  const hasReasoning = !!(reasoning && reasoning.trim());

  return (
    <div className={`assistant-turn fade-in${isStreaming ? ' assistant-turn--streaming' : ''}`}>
      <span className="assistant-turn__bullet"> {'>'}</span>
      <div className="assistant-turn__content">
        {/* Streaming: bounce-dot thinking indicator */}
        {isStreaming && (
          <ThinkingIndicator elapsedMs={elapsedMs} />
        )}

        {/* Non-streaming: collapsible reasoning block */}
        {!isStreaming && hasReasoning && (
          <CollapsibleReasoning reasoning={reasoning!} elapsedMs={elapsedMs} />
        )}

        {/* Markdown prose content */}
        {!isStreaming && content && (
          <AssistantProse content={content} isStreaming={false} />
        )}

        {/* Final timing stats — only on the last (most recent) assistant message */}
        {isLast && !isStreaming && (tokenCount > 0 || elapsedMs > 0) && (
          <ThinkingFinal elapsedMs={elapsedMs} tokenCount={tokenCount} />
        )}
      </div>
    </div>
  );
};

// ── Collapsible reasoning ───────────────────────────────────────────────────────

function CollapsibleReasoning({ reasoning, elapsedMs }: { reasoning: string; elapsedMs: number }): React.ReactElement {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="reasoning-collapsible">
      <button
        className="reasoning-collapsible__toggle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="reasoning-collapsible__icon">{expanded ? '▼' : '▶'}</span>
        <span className="reasoning-collapsible__label">Thinking</span>
        <span className="reasoning-collapsible__meta">{formatElapsed(elapsedMs)}</span>
      </button>
      {expanded && (
        <div className="reasoning-collapsible__body fade-in">
          {reasoning}
        </div>
      )}
    </div>
  );
}

function formatElapsed(ms: number): string {
  if (ms < 1000) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}