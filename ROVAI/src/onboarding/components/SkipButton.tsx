import React from 'react';

export interface SkipButtonProps {
  onClick: () => void;
  label?: string;
}

export const SkipButton: React.FC<SkipButtonProps> = ({ onClick, label = 'Skip setup' }) => (
  <button type="button" onClick={onClick} className="rv-btn rv-btn--quiet nav-btn-skip" data-testid="btn-skip">
    {label}
  </button>
);
