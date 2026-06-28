import React from 'react';
import type { ConnectionStatus } from '@/types';

interface Props {
  status: ConnectionStatus;
  message?: string;
}

export const StatusIndicator: React.FC<Props> = ({ status, message }) => {
  const dotClass = `status-dot status-${status}`;
  return (
    <div className="status-indicator" aria-label={`Connection status: ${status}`}>
      <span className={dotClass}></span>
      <span className="status-text">{message || status}</span>
    </div>
  );
};
