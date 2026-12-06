import React from 'react';
import type { Citation } from '../state/types';
import { useConversation } from '../state/store';

export interface CitationsListProps {
  citations: Citation[];
}

export const CitationsList: React.FC<CitationsListProps> = ({ citations }) => {
  const { state } = useConversation();
  const locale = state.locale || 'ar';

  if (!citations || citations.length === 0) return null;

  const getDomain = (urlStr: string) => {
    try {
      const u = new URL(urlStr);
      return u.hostname.replace(/^www\./, '');
    } catch {
      return urlStr;
    }
  };

  return (
    <div className="citations-container" dir="auto">
      <div className="citations-title">
        {locale === 'ar' ? 'المصادر / Sources' : 'Sources'} ({citations.length})
      </div>
      <div className="citations-grid">
        {citations.map((c, index) => {
          const domain = getDomain(c.url);
          return (
            <a
              key={index}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="citation-chip"
              title={`${c.title}\n${c.snippet || c.url}`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>{c.title || domain}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
};
