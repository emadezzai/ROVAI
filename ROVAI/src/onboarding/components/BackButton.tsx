import React from 'react';
import { BackIcon } from './Icons';

export const BackButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" onClick={onClick} className="rv-btn rv-btn--quiet" data-testid="btn-back">
    <BackIcon />
    Back
  </button>
);
