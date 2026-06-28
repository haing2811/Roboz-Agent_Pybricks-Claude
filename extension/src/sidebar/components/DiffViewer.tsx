import React from 'react';
import type { FileDiff as FileDiffType } from '@/types';
import { DiffLine } from './DiffLine';

interface Props {
  diffs: FileDiffType[];
  onAccept: () => void;
  onReject: () => void;
}

function splitIntoLines(content: string): string[] {
  return content.split(/\r?\n/);
}

export const DiffViewer: React.FC<Props> = ({ diffs, onAccept, onReject }) => {
  return (
    <div className="diff-viewer">
      <div className="diff-viewer-header">
        <h3>Proposed Changes</h3>
        <div className="diff-actions">
          <button className="btn-primary" onClick={onAccept} type="button">
            Accept
          </button>
          <button className="btn-secondary" onClick={onReject} type="button">
            Reject
          </button>
        </div>
      </div>
      {diffs.map((diff) => {
        const oldLines = diff.oldContent ? splitIntoLines(diff.oldContent) : [];
        const newLines = diff.newContent ? splitIntoLines(diff.newContent) : [];

        return (
          <div key={diff.path} className="diff-file">
            <div className="diff-file-header">{diff.path}</div>
            <div className="diff-code">
              {diff.type === 'create' &&
                newLines.map((line, i) => (
                  <DiffLine key={`new-${i}`} type="add" line={line} />
                ))}
              {diff.type === 'delete' &&
                oldLines.map((line, i) => (
                  <DiffLine key={`old-${i}`} type="del" line={line} />
                ))}
              {diff.type === 'update' && (
                <>
                  {oldLines.map((line, i) => (
                    <DiffLine key={`old-${i}`} type="del" line={line} />
                  ))}
                  {newLines.map((line, i) => (
                    <DiffLine key={`new-${i}`} type="add" line={line} />
                  ))}
                </>
              )}
              {/* Renames: just show paths; in practice diff would show full content */}
              {diff.type === 'rename' && (
                <DiffLine
                  type="context"
                  line={`Renamed: ${diff.oldPath} → ${diff.path}`}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};