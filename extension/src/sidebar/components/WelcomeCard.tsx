import React, { useState } from 'react';

/* ============================================================
   Pixel Robot SVG — 48×52 viewBox, orange body, dark eyes/legs
   ============================================================ */
export const PixelRobotSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    width="48"
    height="52"
    viewBox="0 0 48 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Head — orange fill */}
    <rect x="8"  y="0"  width="32" height="26" fill="#e8622a" />
    {/* Head shading — darker orange top */}
    <rect x="8"  y="0"  width="32" height="6"  fill="#c44e1a" />
    {/* Left eye socket */}
    <rect x="12" y="8"  width="10" height="10" fill="#090912" />
    {/* Right eye socket */}
    <rect x="26" y="8"  width="10" height="10" fill="#090912" />

    {/* Antenna stalk */}
    <rect x="22" y="-6" width="4"  height="8"  fill="#e8622a" />
    {/* Antenna tip */}
    <rect x="19" y="-10" width="10" height="6" fill="#e8622a" />
    {/* Antenna highlight */}
    <rect x="22" y="-10" width="4"  height="2"  fill="#ff8c5a" />

    {/* Body — orange fill */}
    <rect x="4"  y="26" width="40" height="20" fill="#e8622a" />
    {/* Body shading bottom */}
    <rect x="4"  y="38" width="40" height="8"  fill="#c44e1a" />
    {/* Chest panel */}
    <rect x="16" y="29" width="16" height="8"  fill="#090912" />
    {/* Chest dot (blinking LED, animated via CSS) */}
    <rect x="22" y="31" width="4"  height="4"  fill="#e8622a">
      <animate
        attributeName="fill"
        values="#e8622a;#ff8c5a;#e8622a"
        dur="2s"
        repeatCount="indefinite"
      />
    </rect>

    {/* Left arm */}
    <rect x="0"  y="26" width="6"  height="16" fill="#e8622a" />
    {/* Right arm */}
    <rect x="42" y="26" width="6"  height="16" fill="#e8622a" />
    {/* Arm joints */}
    <rect x="0"  y="26" width="6"  height="4"  fill="#c44e1a" />
    <rect x="42" y="26" width="6"  height="4"  fill="#c44e1a" />

    {/* Left leg */}
    <rect x="10" y="46" width="8"  height="6"  fill="#090912" />
    {/* Right leg */}
    <rect x="30" y="46" width="8"  height="6"  fill="#090912" />

    {/* Leg highlight tops */}
    <rect x="10" y="46" width="8"  height="2"  fill="#1e1e30" />
    <rect x="30" y="46" width="8"  height="2"  fill="#1e1e30" />
  </svg>
);

/* ============================================================
   Username Setup Screen — shown on first load (no saved name)
   ============================================================ */
interface UsernameSetupProps {
  onSubmit: (name: string) => void;
}

export const UsernameSetup: React.FC<UsernameSetupProps> = ({ onSubmit }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a name');
      return;
    }
    if (trimmed.length < 2) {
      setError('Name must be at least 2 characters');
      return;
    }
    if (trimmed.length > 24) {
      setError('Name must be 24 characters or less');
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <div className="welcome-screen">
      <div className="welcome-card">
        <PixelRobotSvg className="welcome-card__robot" />

        <p className="welcome-screen__title">Roboz Agent</p>
        <p className="setup-subtitle">v1.0 — first time setup</p>

        <form onSubmit={handleSubmit}>
          <input
            className="setup-input"
            type="text"
            placeholder="Enter your name..."
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            maxLength={24}
            autoFocus
          />
          {error && <p className="setup-error">{error}</p>}
          <button type="submit" className="setup-btn">
            START
          </button>
        </form>
      </div>
    </div>
  );
};

/* ============================================================
   Welcome Back Card — shown when username is already saved
   ============================================================ */
interface WelcomeBackCardProps {
  username: string;
  fadingOut?: boolean;
}

export const WelcomeBackCard: React.FC<WelcomeBackCardProps> = ({ username, fadingOut }) => (
  <div className={`welcome-back-card${fadingOut ? ' fade-out' : ''}`}>
    {/* ASCII-style header line */}
    <div className="welcome-back-card__header">
      ──&nbsp;<span className="welcome-back-card__ai-name">Roboz Agent</span>
      &nbsp;v1.0&nbsp;
      ─────────────
    </div>

    <p className="welcome-back-card__title">Welcome back,&nbsp;{username}!</p>

    <PixelRobotSvg className="welcome-back-card__robot" />

    <p className="welcome-back-card__meta">
      Roboz Agent<br />
      Created by RobotRizz
    </p>

    <p className="welcome-back-card__hint">
      try a command or ask me anything&nbsp;↓
    </p>
  </div>
);