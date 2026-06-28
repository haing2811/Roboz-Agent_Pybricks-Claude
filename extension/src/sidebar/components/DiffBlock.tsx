import React from 'react';
import type { FileDiff } from '@/types';

interface DiffBlockProps {
  diff: FileDiff;
  onAccept?: () => void;
  onReject?: () => void;
}

interface DiffLine {
  type: 'add' | 'del' | 'ctx' | 'hunk';
  content: string;
  oldLine?: number;
  newLine?: number;
}

function parseDiff(oldContent: string, newContent: string): DiffLine[] {
  const lines: DiffLine[] = [];
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  // Simplified diff: show all new lines as adds, all old unique as dels
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  let oldIdx = 0;
  let newIdx = 0;

  while (oldIdx < oldLines.length || newIdx < newLines.length) {
    const oldLine = oldLines[oldIdx];
    const newLine = newLines[newIdx];

    if (oldLine === newLine) {
      lines.push({ type: 'ctx', content: oldLine, oldLine: oldIdx + 1, newLine: newIdx + 1 });
      oldIdx++;
      newIdx++;
    } else if (newSet.has(oldLine) && !oldSet.has(newLine)) {
      // old line was removed
      lines.push({ type: 'del', content: oldLine, oldLine: oldIdx + 1 });
      oldIdx++;
    } else {
      // new line was added
      lines.push({ type: 'add', content: newLine, newLine: newIdx + 1 });
      newIdx++;
    }

    if (oldIdx >= oldLines.length && newIdx < newLines.length) {
      // Remaining new lines are all adds
      for (; newIdx < newLines.length; newIdx++) {
        lines.push({ type: 'add', content: newLines[newIdx], newLine: newIdx + 1 });
      }
      break;
    }
    if (newIdx >= newLines.length && oldIdx < oldLines.length) {
      // Remaining old lines are all dels
      for (; oldIdx < oldLines.length; oldIdx++) {
        lines.push({ type: 'del', content: oldLines[oldIdx], oldLine: oldIdx + 1 });
      }
      break;
    }
  }

  return lines;
}

function getDiffStats(lines: DiffLine[]) {
  let adds = 0;
  let dels = 0;
  for (const line of lines) {
    if (line.type === 'add') adds++;
    if (line.type === 'del') dels++;
  }
  return { adds, dels };
}

export const DiffBlock: React.FC<DiffBlockProps> = ({ diff, onAccept, onReject }) => {
  const lines = parseDiff(diff.oldContent || '', diff.newContent || '');
  const stats = getDiffStats(lines);

  return (
    <div className="diff-block">
      <div className="diff-header">
        <span className="diff-filename">{diff.path}</span>
        <span className="diff-stats">
          {stats.adds > 0 && (
            <span className="diff-stats__adds">+{stats.adds}</span>
          )}
          {' '}
          {stats.dels > 0 && (
            <span className="diff-stats__dels">−{stats.dels}</span>
          )}
        </span>
      </div>
      <div className="diff-table">
        {lines.map((line, i) => (
          <div key={i} className={`diff-line diff-line--${line.type}`}>
            <div className="diff-gutter">
              {line.oldLine ?? line.newLine ?? ''}
            </div>
            <div className="diff-content">{line.content}</div>
          </div>
        ))}
      </div>
      {(onAccept || onReject) && (
        <div className="diff-actions">
          {onAccept && <span className="diff-action-accept" onClick={onAccept}>Accept</span>}
          {onReject && <span className="diff-action-reject" onClick={onReject}>Reject</span>}
        </div>
      )}
    </div>
  );
};
