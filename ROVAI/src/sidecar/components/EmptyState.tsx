import React, { useEffect, useState } from 'react';
import { useConversation } from '../state/store';
import { RovaiLogo } from './RovaiLogo';
import { t } from '../i18n';
import { usePageContext } from '../hooks/usePageContext';
import { getDismissedTips, dismissTip, nextTip, type Tip } from '../lib/tips';

export interface EmptyStateProps {
  onSelectSuggestion?: (prompt: string, opts?: { readOnly?: boolean }) => void;
}

// One coherent 16px line-icon family for the quick suggestions.
const ICON_PATHS: Record<string, React.ReactNode> = {
  doc: (
    <>
      <path d="M4 2.5h6.5L16 8v13.5H4z" />
      <path d="M10 2.5V8h6" />
      <path d="M7.5 12.5h5M7.5 16h5" />
    </>
  ),
  spark: (
    <>
      <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m20 20-5-5" />
    </>
  ),
  play: (
    <>
      <path d="M6 4.5 19 12 6 19.5z" />
    </>
  ),
  code: (
    <>
      <path d="m9 8-5 4 5 4M15 8l5 4-5 4" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  scale: (
    <>
      <path d="M12 4v16M6 8h12" />
      <path d="m6 8-3 6h6zM18 8l-3 6h6z" />
      <path d="M4.5 20h15" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h13M13 6l6 6-6 6" />
    </>
  ),
};

const SuggestionIcon: React.FC<{ name: string }> = ({ name }) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {ICON_PATHS[name] ?? ICON_PATHS.arrow}
  </svg>
);

export const EmptyState: React.FC<EmptyStateProps> = ({ onSelectSuggestion }) => {
  const { state } = useConversation();
  const locale = state.locale || 'ar';
  const [tip, setTip] = useState<Tip | null>(null);

  const page = usePageContext(locale, state.selection?.text, true);

  // Tips only surface on the empty state — never mid-conversation.
  useEffect(() => {
    void getDismissedTips().then((d) => setTip(nextTip(d)));
  }, []);

  const fallback = [
    { icon: 'doc', label: t('summarizeLabel', locale), prompt: t('summarizePrompt', locale) },
    { icon: 'search', label: t('extractLabel', locale), prompt: t('extractPrompt', locale) },
    { icon: 'compass', label: t('controlLabel', locale), prompt: t('controlPrompt', locale), action: true },
    { icon: 'spark', label: t('explainLabel', locale), prompt: t('explainPrompt', locale) },
  ];

  const suggestions = page.suggestions && page.suggestions.length ? page.suggestions : fallback;

  return (
    <div className="empty-state">
      <div className="empty-logo" aria-hidden="true">
        <RovaiLogo size={52} animated />
      </div>
      <div className="empty-brand-pill" dir="ltr">
        <span className="empty-brand-dot" />
        ROVAI · AI Assistant
      </div>

      <div className="empty-title">{t('welcomeTitle', locale)}</div>
      <div className="empty-subtitle">{t('welcomeSubtitle', locale)}</div>

      <div className="suggestions-grid">
        {suggestions.map((item, idx) => (
          <button
            key={idx}
            className={`suggestion-chip${'wide' in item && item.wide ? ' suggestion-chip--wide' : ''}`}
            onClick={() => onSelectSuggestion?.(item.prompt, { readOnly: !item.action })}
          >
            <span className="suggestion-chip-icon">
              <SuggestionIcon name={item.icon} />
            </span>
            <span className="suggestion-chip-label">{item.label}</span>
          </button>
        ))}
      </div>

      {tip && (
        <div className="tip-card" role="note" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
          <span className="tip-text">{locale === 'ar' ? tip.ar : tip.en}</span>
          <button
            type="button"
            className="tip-dismiss"
            aria-label={locale === 'ar' ? 'إخفاء التلميح' : 'Dismiss tip'}
            onClick={() => {
              void dismissTip(tip.id);
              setTip(null);
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
