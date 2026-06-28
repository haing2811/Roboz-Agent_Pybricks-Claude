import React from 'react';

interface CollapsedSummaryProps {
  type: 'remove' | 'add' | 'read' | 'match';
  count: number;
  customText?: string;
}

export const CollapsedSummary: React.FC<CollapsedSummaryProps> = ({ type, count, customText }) => {
  const text =
    customText ||
    (() => {
      switch (type) {
        case 'remove':
          return `Removed ${count} line${count !== 1 ? 's' : ''}`;
        case 'add':
          return `Added ${count} line${count !== 1 ? 's' : ''}`;
        case 'read':
          return `Read ${count} line${count !== 1 ? 's' : ''}`;
        case 'match':
          return `${count} match${count !== 1 ? 'es' : ''} found`;
        default:
          return '';
      }
    })();

  const countStr = String(count);
  const beforeCount = text.slice(0, text.indexOf(countStr));
  const afterCount = text.slice(text.indexOf(countStr) + countStr.length);

  return (
    <div className="collapsed-summary">
      <span className="branch-glyph">└</span>
      <span className="collapsed-summary__text">
        {beforeCount}
        <span className="count">{countStr}</span>
        {afterCount}
      </span>
    </div>
  );
};
