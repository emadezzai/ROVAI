import React from 'react';

export interface PauseButtonProps {
  paused: boolean;
  onToggle: () => void;
  className?: string;
}

export function PauseButton({
  paused,
  onToggle,
  className = '',
}: PauseButtonProps): React.JSX.Element {
  return (
    <button
      id="cc-overlay-stop-button"
      className={className}
      onClick={onToggle}
      type="button"
      aria-label={paused ? 'Resume agent' : 'Take control of the page'}
      data-paused={paused ? 'true' : 'false'}
    >
      {paused ? (
        <svg
          className="cc-icon-play"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 5v14l11-7z" />
        </svg>
      ) : (
        <svg
          className="cc-icon-pause"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
        </svg>
      )}
      <span>{paused ? 'Resume' : 'Take Control'}</span>
    </button>
  );
}
