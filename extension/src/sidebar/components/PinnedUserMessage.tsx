import React from 'react';

interface PinnedUserMessageProps {
  content?: string;
}

export const PinnedUserMessage: React.FC<PinnedUserMessageProps> = ({ content }) => {
  if (!content || content.trim() === '') return null;
  return (
    <div className="pinned-user-message" title={content}>
      <span className="pinned-user-message__text">{content}</span>
    </div>
  );
};
