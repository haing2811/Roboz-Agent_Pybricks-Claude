import React from 'react';

interface InterruptionBlockProps {
  message?: string;
}

export const InterruptionBlock: React.FC<InterruptionBlockProps> = ({
  message = 'Interrupted. Claude stopped mid-task.',
}) => {
  return (
    <div className="interruption-block">
      <span role="img" aria-label="flag">
        ⚑
      </span>{' '}
      {message}
    </div>
  );
};
