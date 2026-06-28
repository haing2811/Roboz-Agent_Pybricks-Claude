import React, { useState, useRef, useEffect } from 'react';
import { HistoryManager } from '../utils/historyManager';

interface InputAreaProps {
  onSend: (text: string) => void;
  onClear: () => void;
  onInterrupt: () => void;
  disabled?: boolean;
  /** When true, Enter submits without slash-menu or history */
  usernameSubmitting?: boolean;
  /** Called when a slash command needs local handling */
  onSlashCommand?: (cmd: string) => void;
}

export const InputArea: React.FC<InputAreaProps> = ({
  onSend,
  onInterrupt,
  disabled,
  usernameSubmitting,
  onSlashCommand,
}) => {
  const [text, setText] = useState('');
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const slashIndex = useRef(0);
  const [tempText, setTempText] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const historyRef = useRef(new HistoryManager());
  const navigatingHistory = useRef(false);
  // Prevent handleChange from re-opening the menu after a command was selected
  const slashJustSelected = useRef(false);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;

    if (slashJustSelected.current) {
      slashJustSelected.current = false;
      setShowSlashMenu(false);
      setText(val);
      return;
    }

    setText(val);
    navigatingHistory.current = false;

    if (val.startsWith('/')) {
      setShowSlashMenu(true);
      slashIndex.current = 0;
    } else {
      setShowSlashMenu(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = textareaRef.current;

    if (showSlashMenu) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        // Only /clear is in the menu
        setShowSlashMenu(false);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        slashJustSelected.current = true;
        setShowSlashMenu(false);
        setText('');
        onSlashCommand?.('/clear');
        return;
      }
      if (e.key === 'Escape') {
        setShowSlashMenu(false);
        onInterrupt();
        return;
      }
    }

    if (e.key === 'Escape')          { e.preventDefault(); onInterrupt(); return; }
    if (e.key === 'l' && e.ctrlKey)  { e.preventDefault(); onSlashCommand?.('/clear'); return; }

    // Shift+Enter → insert newline
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      const start = el?.selectionStart ?? 0;
      const end = el?.selectionEnd ?? 0;
      const next = text.slice(0, start) + '\n' + text.slice(end);
      setText(next);
      requestAnimationFrame(() => {
        if (el) el.selectionStart = el.selectionEnd = start + 1;
      });
      return;
    }

    // History navigation
    if (e.key === 'ArrowUp' && !text) {
      e.preventDefault();
      const entry = historyRef.current.up();
      if (entry !== undefined) {
        if (!navigatingHistory.current) setTempText(text);
        navigatingHistory.current = true;
        setText(entry);
      }
      return;
    }
    if (e.key === 'ArrowDown' && !text) {
      e.preventDefault();
      const entry = historyRef.current.down();
      if (entry !== undefined) {
        setText(entry);
      } else if (tempText !== null) {
        setText(tempText);
        setTempText(null);
        navigatingHistory.current = false;
      }
      return;
    }

    // Plain Enter — submit
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = text.trim();
      if (!trimmed) return;

      if (!usernameSubmitting) {
        historyRef.current.push(trimmed);
      }
      onSend(text);
      setText('');
      setTempText(null);
      if (!usernameSubmitting) historyRef.current.resetIndex();
      setShowSlashMenu(false);
    }
  };

  const handleFocus = () => {
    if (text.startsWith('/')) setShowSlashMenu(true);
  };

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [text]);

  // Click on slash menu item
  const handleClickCommand = () => {
    slashJustSelected.current = true;
    setShowSlashMenu(false);
    setText('');
    onSlashCommand?.('/clear');
  };

  return (
    <div className="input-area">
      {showSlashMenu && (
        <div className="slash-menu">
          <div
            className="slash-item slash-item--selected"
            onClick={handleClickCommand}
          >
            <span className="slash-name">/clear</span>
            <span className="slash-desc">Clear conversation history</span>
          </div>
        </div>
      )}

      <span className="input-prompt">{'>'}</span>
      <textarea
        ref={textareaRef}
        className="input-textarea"
        placeholder="Ask Roboz anything..."
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={() => { setTimeout(() => setShowSlashMenu(false), 200); }}
        disabled={disabled}
        rows={1}
      />
    </div>
  );
};