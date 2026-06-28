import React from 'react';

interface UserMessageProps {
  content: string;
}

export const UserMessage: React.FC<UserMessageProps> = ({ content }) => {
  return (
    <div className="user-message">
      <span className="user-message__text">{content}</span>
    </div>
  );
};