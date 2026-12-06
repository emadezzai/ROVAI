import React, { useState, useRef, useEffect } from 'react';
import { sendNtpQuery, toNavigableUrl } from '../ipc';
import { useAutosuggest } from '../../sidecar/hooks/useAutosuggest';
import { WebSpeechSTT } from '../../voice/stt';
import { PinnedSkills } from './PinnedSkills';

interface SearchBoxProps {
  onSubmitQuery?: (query: string) => void;
}

const speechSupported =
  typeof window !== 'undefined' &&
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

export const SearchBox: React.FC<SearchBoxProps> = ({ onSubmitQuery }) => {
  const [query, setQuery] = useState('');
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sttRef = useRef<WebSpeechSTT | null>(null);
  const suggestions = useAutosuggest(query);

  useEffect(() => () => sttRef.current?.abort(), []);

  const toggleMic = () => {
    if (listening) {
      sttRef.current?.stop();
      sttRef.current = null;
      setListening(false);
      return;
    }
    try {
      // Match the extension's voice pipeline: locale defaults to Arabic →
      // 'ar-SA'. Only when the box already holds clearly-Latin text do we
      // guess the browser locale instead.
      const hasArabic = /[\u0600-\u06FF]/.test(query);
      const hasLatin = /[A-Za-z]/.test(query);
      const language =
        hasArabic || !hasLatin ? 'ar-SA' : navigator.language || 'en-US';
      const stt = new WebSpeechSTT({ language, continuous: true, interimResults: true });
      stt.onPartial((text) => {
        setQuery(text);
        setSuggestIndex(-1);
      });
      stt.onError(() => {
        setListening(false);
        sttRef.current = null;
      });
      stt.start();
      sttRef.current = stt;
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Focus on '/' if not typing in another input/textarea
      if (e.key === '/' && document.activeElement !== inputRef.current) {
        const tagName = document.activeElement?.tagName;
        if (tagName !== 'INPUT' && tagName !== 'TEXTAREA') {
          e.preventDefault();
          inputRef.current?.focus();
        }
      } else if (e.key === 'Escape' && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const pick = (url: string) => {
    // A picked suggestion is a known destination — navigate straight there.
    window.location.href = url;
  };

  const resetInput = () => {
    sttRef.current?.abort();
    sttRef.current = null;
    setListening(false);
    setQuery('');
    setSuggestIndex(-1);
  };

  // Enter / AI button — the default: bare URLs navigate, everything else goes
  // to the assistant, which answers in the page/sidecar.
  const handleAskAi = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (onSubmitQuery) {
      onSubmitQuery(trimmed);
    } else {
      sendNtpQuery(trimmed);
    }
    resetInput();
  };

  // Google button — opt-out web search for when the user wants classic results.
  const handleGoogleSubmit = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    try {
      window.location.href =
        toNavigableUrl(trimmed) ??
        `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
    } catch {
      /* jsdom without navigation */
    }
    resetInput();
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSuggestIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSuggestIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && suggestIndex >= 0 && suggestions[suggestIndex]) {
      e.preventDefault();
      pick(suggestions[suggestIndex].url);
    } else if (e.key === 'Escape') {
      setSuggestIndex(-1);
    }
  };

  return (
    <div className="cc-ntp-search-wrapper">
      <form className="cc-ntp-search" onSubmit={handleAskAi} role="search">
        <div className="cc-ntp-search-input-row">
          <input
            ref={inputRef}
            id="ntp-search-input"
            type="text"
            placeholder="Ask ROVAI AI or search Google…"
            dir={/[\u0600-\u06FF]/.test(query) ? 'rtl' : 'ltr'}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSuggestIndex(-1);
            }}
            onKeyDown={handleKey}
            autoFocus
            autoComplete="off"
            aria-label="Search or ask anything"
          />
        </div>
        <div className="cc-ntp-search-toolbar">
          <div className="cc-ntp-search-tools-left">
            <kbd className="cc-ntp-kbd-shortcut" title="Press / to focus">/</kbd>
            {speechSupported && (
              <button
                type="button"
                className={`cc-ntp-mic-btn${listening ? ' is-listening' : ''}`}
                onClick={toggleMic}
                aria-label={listening ? 'Stop dictation' : 'Dictate'}
                aria-pressed={listening}
                title={listening ? 'Stop dictation' : 'Dictate'}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
                  <line x1="12" y1="18" x2="12" y2="22" />
                </svg>
              </button>
            )}
          </div>
          <div className="cc-ntp-search-tools-right">
            <button
              type="button"
              className="cc-ntp-mode-btn"
              onClick={handleGoogleSubmit}
              aria-label="Search Google"
              title="Search Google"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              Google
            </button>
            <button
              type="submit"
              className="cc-ntp-mode-btn cc-ntp-mode-btn--ai"
              aria-label="Ask ROVAI AI"
              title="Ask ROVAI AI"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </button>
          </div>
        </div>
      </form>

      <PinnedSkills />

      {suggestions.length > 0 && (
        <div className="cc-ntp-autosuggest" role="listbox">
          {suggestions.map((s, i) => (
            <button
              key={s.url}
              type="button"
              role="option"
              aria-selected={i === suggestIndex}
              className={`cc-ntp-autosuggest-item${i === suggestIndex ? ' active' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s.url);
              }}
              onMouseEnter={() => setSuggestIndex(i)}
            >
              <span className="cc-ntp-autosuggest-title">{s.title}</span>
              <span className="cc-ntp-autosuggest-url">{s.url}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
