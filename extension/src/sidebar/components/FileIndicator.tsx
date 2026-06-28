import React from 'react';
import type { EditorFile } from '@/types';

interface FileIndicatorProps {
  activeFile: EditorFile | null;
  /** Open tabs — resolved from DOM tablist */
  allFiles: EditorFile[];
  /** Transitively resolved imported files — resolved by content script via IndexedDB */
  importedFiles: EditorFile[];
}

export const FileIndicator: React.FC<FileIndicatorProps> = ({
  activeFile,
  // allFiles (open tabs) — kept for future use, displayed in FileIndicator
  importedFiles,
}) => {
  const current = activeFile?.name ?? null;
  const importCount = importedFiles.length;

  return (
    <div className="file-indicator">
      <div className="file-indicator__current">
        <span className="file-indicator__label">file</span>
        <span className="file-indicator__name">{current || 'none'}</span>
      </div>
      {importCount > 0 && (
        <div className="file-indicator__imports">
          <span className="file-indicator__label">imports</span>
          <span className="file-indicator__import-list">
            {importedFiles.map((f, i) => (
              <span key={f.name}>
                {i > 0 && <span className="file-indicator__sep">·</span>}
                <span className="file-indicator__import-name">{f.name}</span>
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
};