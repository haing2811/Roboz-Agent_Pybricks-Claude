import React, { useRef, useEffect, useState } from 'react';
import type { ChatMessage, FileDiff } from '@/types';
import { ChatMessage as ChatMessageComponent } from './ChatMessage';
import { UserMessage } from './UserMessage';
import { DiffBlock } from './DiffBlock';
import { WelcomeBackCard } from './WelcomeCard';

interface ChatMessageListProps {
  messages: ChatMessage[];
  diffs: FileDiff[] | null;
  username?: string | null;
  showWelcome?: boolean;
  welcomeFadingOut?: boolean;
  onAcceptDiff?: (index: number) => void;
  onRejectDiff?: (index: number) => void;
}

const TICK_MS = 150;

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  diffs,
  username,
  showWelcome,
  welcomeFadingOut,
  onAcceptDiff,
  onRejectDiff,
}) => {
  const endRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Live elapsed timer — only runs while at least one message is streaming
  const [elapsedMs, setElapsedMs] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamStartRef = useRef<number | null>(null);

  useEffect(() => () => { if (tickRef.current) clearInterval(tickRef.current); }, []);

  // Find the last assistant message to determine if streaming
  const allAssistantMsgs = messages.filter((m) => m.role === 'assistant');
  const lastAssistant = allAssistantMsgs[allAssistantMsgs.length - 1];
  const isStreaming = lastAssistant?.isStreaming ?? false;

  useEffect(() => {
    if (!isStreaming) {
      if (tickRef.current) { clearInterval(tickRef.current); tickRef.current = null; }
      streamStartRef.current = null;
      return;
    }
    if (streamStartRef.current === null) streamStartRef.current = Date.now();
    if (tickRef.current) return;
    tickRef.current = setInterval(() => {
      if (streamStartRef.current !== null) setElapsedMs(Date.now() - streamStartRef.current);
    }, TICK_MS);
  }, [isStreaming]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (isNearBottom) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, diffs, elapsedMs]);

  const estimatedTokens = lastAssistant?.content ? Math.round(lastAssistant.content.length / 4) : 0;

  // Determine which assistant message (if any) is the last one needing ThinkingFinal stats
  const lastAssistantId = lastAssistant?.id;

  // Build enriched assistant messages with live elapsedMs merged in
  const assistantMsgs = allAssistantMsgs.map((msg) => ({
    ...msg,
    elapsedMs: msg.elapsedMs ?? (isStreaming ? elapsedMs : msg.elapsedMs ?? 0),
    tokenCount: msg.tokenCount ?? (msg === lastAssistant ? estimatedTokens : 0),
  }));

  return (
    <div className="conversation-stream" ref={containerRef}>
      <div className="conversation-content">
        {showWelcome && (
          <WelcomeBackCard username={username ?? ''} fadingOut={welcomeFadingOut} />
        )}

        {messages.map((msg) => {
          // User message
          if (msg.role === 'user') {
            return <UserMessage key={msg.id} content={msg.content} />;
          }

          // System message (interrupt notice / error)
          if (msg.role === 'system') {
            return (
              <div key={msg.id} className="system-line fade-in">
                <span className="system-line__text">{msg.content}</span>
              </div>
            );
          }

          // Assistant message — use new component-based API
          const enriched = assistantMsgs.find((m) => m.id === msg.id);
          if (!enriched) return null;

          return (
            <ChatMessageComponent
              key={msg.id}
              reasoning={enriched.reasoning}
              content={enriched.content}
              isStreaming={enriched.isStreaming}
              isLast={msg.id === lastAssistantId}
              elapsedMs={enriched.elapsedMs ?? 0}
              tokenCount={enriched.tokenCount ?? 0}
            />
          );
        })}

        {diffs && diffs.length > 0 && (
          <div className="diff-section">
            {diffs.map((diff, i) => (
              <DiffBlock
                key={i}
                diff={diff}
                onAccept={onAcceptDiff ? () => onAcceptDiff(i) : undefined}
                onReject={onRejectDiff ? () => onRejectDiff(i) : undefined}
              />
            ))}
          </div>
        )}

        <div ref={endRef} />
      </div>
    </div>
  );
};