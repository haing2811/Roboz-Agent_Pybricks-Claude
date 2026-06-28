import React from 'react';
import { parseMarkdown } from '../utils/markdown';

interface AssistantProseProps {
  content: string;
  isStreaming?: boolean;
}

/**
 * Renders assistant prose from raw markdown string.
 * Uses a custom regex parser (no npm packages).
 * Falls back to plain text display if nothing to render.
 */
export const AssistantProse: React.FC<AssistantProseProps> = ({ content, isStreaming }) => {
  if (!content) return null;

  let nodes: React.ReactNode;
  try {
    nodes = parseMarkdown(content, !!isStreaming);
  } catch (err) {
    // Markdown parser threw — fall back to safe escaped plain text so the
    // message still shows instead of blanking the whole chat.
    console.warn('[AssistantProse] parseMarkdown failed, using plain text fallback', err);
    nodes = <span>{content}</span>;
  }

  return (
    <div className="assistant-prose">
      {nodes}
    </div>
  );
};