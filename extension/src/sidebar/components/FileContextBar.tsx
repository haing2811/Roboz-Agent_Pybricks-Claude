import React, { useState } from 'react';

interface FileContextBarProps {
  activeFile: string;
  importedFiles: string[];
}

/**
 * Bar displayed between the conversation and the input area.
 * Shows the active file name at all times.
 * Clicking it toggles the imported files panel.
 */
export const FileContextBar: React.FC<FileContextBarProps> = ({ activeFile, importedFiles }) => {
  const [expanded, setExpanded] = useState(false);
  const hasImports = importedFiles.length > 0;

  return (
    <div className="file-context-bar">
      <button
        className="file-context-bar__main"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        title={hasImports ? (expanded ? 'Collapse imports' : 'Expand imports') : activeFile}
      >
        <span className="file-context-bar__icon">
          {hasImports ? (expanded ? '▼' : '▶') : '●'}
        </span>
        <span className="file-context-bar__filename">
          {activeFile || 'no file'}
        </span>
        {hasImports && (
          <span className="file-context-bar__count">
            {importedFiles.length} import{importedFiles.length !== 1 ? 's' : ''}
          </span>
        )}
      </button>

      {expanded && hasImports && (
        <div className="file-context-bar__imports fade-in">
          {importedFiles.map((file, i) => (
            <span key={i} className="file-context-bar__import-item">
              {file}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};