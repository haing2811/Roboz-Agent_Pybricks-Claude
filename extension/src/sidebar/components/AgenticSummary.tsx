import React from 'react';

interface ActivityEntry {
  type: 'think' | 'search' | 'read' | 'run' | 'edit';
  count: number;
  duration?: number; // in seconds
}

interface AgenticSummaryProps {
  duration?: number; // total thinking duration in seconds
  activities: ActivityEntry[];
}

export const AgenticSummary: React.FC<AgenticSummaryProps> = ({ duration, activities }) => {
  if (!activities || activities.length === 0) return null;

  const parts: string[] = [];

  if (duration !== undefined && duration > 0) {
    parts.push(`Thought for ${Math.round(duration)}s`);
  }

  activities.forEach((activity) => {
    const { type, count } = activity;
    const label = count === 1 ? type.replace(/e?s$/, '') : type + 's';
    switch (type) {
      case 'search':
        parts.push(`searched for ${count} pattern${count !== 1 ? 's' : ''}`);
        break;
      case 'read':
        parts.push(`read ${count} file${count !== 1 ? 's' : ''}`);
        break;
      case 'run':
        parts.push(`ran ${count} command${count !== 1 ? 's' : ''}`);
        break;
      case 'edit':
        parts.push(`edited ${count} file${count !== 1 ? 's' : ''}`);
        break;
      default:
        parts.push(`${label} (${count})`);
    }
  });

  const text = parts.join(', ');

  return <div className="agentic-summary">{text}</div>;
};
