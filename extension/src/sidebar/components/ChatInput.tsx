import React, { useState, useRef } from 'react';

interface Props {
  onSend: (text: string) => void;
  onClear: () => void;
}

export const ChatInput: React.FC<Props> = ({ onSend, onClear }) => {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
    // Reset height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleChange: React.ChangeEventHandler<HTMLTextAreaElement> = (e) => {
    setText(e.target.value);
    // Auto-resize
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
  };

  return (
    <div className="chat-input-container">
      <textarea
        ref={textareaRef}
        className="chat-input"
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="Ask something about your code..."
        rows={1}
      />
      <div className="chat-input-actions">
        <button className="btn-secondary" onClick={onClear} type="button">
          Clear
        </button>
        <button
          className="btn-primary"
          onClick={handleSubmit}
          disabled={!text.trim()}
          type="button"
        >
          Send
        </button>
      </div>
    </div>
  );
};
