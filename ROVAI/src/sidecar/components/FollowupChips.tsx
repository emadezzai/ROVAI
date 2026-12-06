import React from 'react';
import type { Followup } from '../../shared/llm/followups';
import { detectTextDirection } from '../lib/bidi';

export interface FollowupChipsProps {
  suggestions: Followup[];
  loading?: boolean;
  locale?: 'ar' | 'en';
  onPick: (prompt: string) => void;
}

/** Four "what next" chips, sitting directly above the composer. */
export const FollowupChips: React.FC<FollowupChipsProps> = ({
  suggestions,
  loading = false,
  locale = 'ar',
  onPick,
}) => {
  if (loading && suggestions.length === 0) {
    return (
      <div className="followups" data-testid="followups-loading" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="followup-chip followup-chip--skeleton" />
        ))}
      </div>
    );
  }

  if (suggestions.length === 0) return null;

  return (
    <div
      className="followups"
      dir="auto"
      data-testid="followups"
      role="group"
      aria-label={locale === 'ar' ? 'اقتراحات للخطوة التالية' : 'Suggested next steps'}
    >
      {suggestions.map((s, i) => (
        <button
          key={`${s.label}-${i}`}
          type="button"
          className="followup-chip"
          dir={detectTextDirection(s.label)}
          title={s.prompt}
          onClick={() => onPick(s.prompt)}
        >
          <svg
            className="followup-chip-icon"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4.5 13.4 9l4.5 1.4-4.5 1.4L12 16.3l-1.4-4.5L6.1 10.4 10.6 9z" />
          </svg>
          <span className="followup-chip-label">{s.label}</span>
        </button>
      ))}
    </div>
  );
};
