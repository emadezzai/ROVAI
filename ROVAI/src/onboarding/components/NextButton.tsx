import React from 'react';
import { ArrowIcon } from './Icons';

export interface NextButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export const NextButton: React.FC<NextButtonProps> = ({ onClick, disabled = false, label = 'Continue' }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="rv-btn rv-btn--primary nav-btn-next" data-testid="btn-next">
    {label}
    <ArrowIcon />
  </button>
);
