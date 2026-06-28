import React from 'react';

interface StatusBarProps {
  onCollapse?: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({ onCollapse }) => {
  return (
    <div className="status-bar">
      <div className="status-bar__left">
        {onCollapse && (
          <button
            className="status-bar__collapse"
            onClick={onCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <svg
              className="collapse-arrow"
              viewBox="0 0 16 16"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M4 6l4 4 4-4"
                stroke="#D96060"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </button>
        )}
        <span className="status-bar__accept-hint">
          <span className="chevrons">▶▶</span> accept edits on
        </span>
        <span className="status-bar__interrupt-hint">esc to interrupt</span>
      </div>
    </div>
  );
};