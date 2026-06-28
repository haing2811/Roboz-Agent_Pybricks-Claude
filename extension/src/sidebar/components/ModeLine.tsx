import React from 'react';
import type { EditorFile } from '@/types';

interface ModeLineProps {
  acceptEdits?: boolean;
  onToggleAcceptEdits?: () => void;
  activeFile?: EditorFile | null;
  /** Transitively resolved imported files from content script */
  importedFiles?: EditorFile[];
}

export const ModeLine: React.FC<ModeLineProps> = ({
  acceptEdits = true,
  onToggleAcceptEdits,
  activeFile,
  importedFiles = [],
}) => {
  return (
    <div className="mode-line">
      <span className="mode-line__icon">⏵⏵</span>
      <button
        className="mode-line__toggle"
        onClick={onToggleAcceptEdits}
        title={acceptEdits ? 'Click to toggle auto-accept' : 'Auto-accept edits off'}
      >
        <span className={`mode-line__status ${acceptEdits ? '' : 'mode-line__status--off'}`}>
          accept edits {acceptEdits ? 'on' : 'off'}
        </span>
      </button>
      {activeFile && (
        <>
          <span className="mode-line__sep">·</span>
          <span className="mode-line__file" title={activeFile.name}>
            {activeFile.name}
          </span>
        </>
      )}
      <span className="mode-line__spacer" />
      {importedFiles.length > 0 && (
        <div className="import-links">
          {importedFiles.map((f) => (
            <span key={f.name} className="import-link-item">
              <span className="import-link-arrow">→</span>
              <span className="import-link-name" title={f.name}>
                {f.name}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};