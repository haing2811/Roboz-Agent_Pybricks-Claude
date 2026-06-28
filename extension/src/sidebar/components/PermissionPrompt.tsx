import React from 'react';

interface PermissionPromptProps {
  tool: string;
  command?: string;
  onYes: () => void;
  onNo: () => void;
  onAlways?: () => void;
  onSkip?: () => void;
}

export const PermissionPrompt: React.FC<PermissionPromptProps> = ({
  tool,
  command,
  onYes,
  onNo,
  onAlways,
  onSkip,
}) => {
  return (
    <div className="perm-block">
      <div className="perm-warning">
        <span>⚠</span>
        <span>Allow {tool} to execute the following?</span>
      </div>
      {command && <div className="perm-command">{command}</div>}
      <div className="perm-options">
        <span className="perm-option" onClick={onYes}>
          <span className="perm-option__key">[y]</span> Yes
        </span>
        <span className="perm-option" onClick={onNo}>
          <span className="perm-option__key">[n]</span> No
        </span>
        {onAlways && (
          <span className="perm-option" onClick={onAlways}>
            <span className="perm-option__key">[a]</span> Always allow {tool}
          </span>
        )}
        {onSkip && (
          <span className="perm-option" onClick={onSkip}>
            <span className="perm-option__key">[s]</span> Skip this time
          </span>
        )}
      </div>
    </div>
  );
};
