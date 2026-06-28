import React from 'react';

interface Props {
  type: 'add' | 'del' | 'context';
  line: string;
}

export const DiffLine: React.FC<Props> = ({ type, line }) => {
  let prefix = ' ';
  if (type === 'add') prefix = '+';
  if (type === 'del') prefix = '-';
  return (
    <div className={`diff-line diff-${type}`}>
      <span className="diff-prefix">{prefix}</span>
      <span className="diff-content">{line}</span>
    </div>
  );
};