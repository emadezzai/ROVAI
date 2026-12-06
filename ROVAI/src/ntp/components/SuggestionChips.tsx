import React from 'react';
import { openSidecarWithPrompt } from '../ipc';

export const DEFAULT_SUGGESTION_CHIPS = [
  { label: 'Summarize my open tabs', icon: 'tabs' },
  { label: 'Find my GitHub repos', icon: 'code' },
  { label: 'Help me write an email', icon: 'mail' },
  { label: 'Draft a quick plan', icon: 'list' },
] as const;

function ChipIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'tabs':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 9h18" />
        </svg>
      );
    case 'code':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case 'mail':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
    default:
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" fill="currentColor" />
          <circle cx="4" cy="12" r="1" fill="currentColor" />
          <circle cx="4" cy="18" r="1" fill="currentColor" />
        </svg>
      );
  }
}

interface SuggestionChipsProps {
  onSelectQuery?: (query: string) => void;
}

export const SuggestionChips: React.FC<SuggestionChipsProps> = ({ onSelectQuery }) => {
  const handleClick = (label: string) => {
    if (onSelectQuery) {
      onSelectQuery(label);
    } else {
      openSidecarWithPrompt(label);
    }
  };

  return (
    <div className="cc-ntp-chips">
      {DEFAULT_SUGGESTION_CHIPS.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className="cc-ntp-chip"
          onClick={() => handleClick(chip.label)}
        >
          <span className="cc-ntp-chip-icon" aria-hidden="true">
            <ChipIcon kind={chip.icon} />
          </span>
          <span>{chip.label}</span>
        </button>
      ))}
    </div>
  );
};
