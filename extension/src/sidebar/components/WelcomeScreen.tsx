import React from 'react';

export const WelcomeScreen: React.FC = () => {
  return (
    <div className="welcome-screen">
      <p className="welcome-title">Roboz Agent</p>
      <p className="welcome-model">connected to localhost:3210</p>
      <p className="welcome-hint">Type a message to get started.</p>
    </div>
  );
};