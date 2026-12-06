import React, { useRef, useState, useEffect } from 'react';
import { useConversation } from '../state/store';
import { RovaiLogo } from './RovaiLogo';
import { MSG } from '../../shared/ipc/types';
import { getProviders } from '../../shared/providers/client';
import { ContextMeter, estimateTokens, contextWindowFor } from './ContextMeter';
import type { ThemeMode } from '../state/types';

export interface HeaderProps {
  onNewChat?: () => void;
  onOpenHistory?: () => void;
  /** Opens the tasks panel (active agents + scheduled). */
  onOpenTasks?: () => void;
  /** Opens the current thread in a full browser tab. Hidden when already there. */
  onOpenFullscreen?: () => void;
  /** Exports the current conversation to a styled print-ready PDF. */
  onExportPdf?: () => void;
  /** Whether the header is rendered inside a full browser tab vs the side panel. */
  isTab?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onNewChat,
  onOpenHistory,
  onOpenTasks,
  onOpenFullscreen,
  onExportPdf,
  isTab = false,
}) => {
  const { state, dispatch } = useConversation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatModelId, setChatModelId] = useState('');
  useEffect(() => {
    void getProviders().then((r) => setChatModelId(r.data?.slots.chat?.modelId ?? ''));
  }, []);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleToggleTheme = () => {
    const nextTheme: Record<ThemeMode, ThemeMode> = {
      system: 'dark',
      dark: 'light',
      light: 'system',
    };
    const target = nextTheme[state.theme] || 'light';
    dispatch({ type: 'SET_THEME', payload: target });

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ 'sidecar-theme': target }).catch(() => {});
    }
  };

  const handleToggleLocale = () => {
    const nextLocale = state.locale === 'ar' ? 'en' : 'ar';
    dispatch({ type: 'SET_LOCALE', payload: nextLocale });
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ 'sidecar-locale': nextLocale }).catch(() => {});
    }
    setMenuOpen(false);
  };

  const [translating, setTranslating] = useState(false);
  const translateTabIdRef = useRef<number | null>(null);

  const handleClear = () => {
    dispatch({ type: 'CLEAR_MESSAGES' });
    onNewChat?.();
  };

  const handleTranslateToggle = async () => {
    setMenuOpen(false);
    if (translating) {
      if (translateTabIdRef.current !== null) {
        await chrome.runtime
          .sendMessage({
            type: MSG.LLM_TRANSLATE_CANCEL,
            payload: { tabId: translateTabIdRef.current },
          })
          .catch(() => {});
      }
      return;
    }

    setTranslating(true);
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id) return;
      translateTabIdRef.current = tab.id;
      await chrome.runtime.sendMessage({
        type: MSG.LLM_TRANSLATE_PAGE,
        payload: { tabId: tab.id },
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Page translation failed:', err);
    } finally {
      setTranslating(false);
      translateTabIdRef.current = null;
    }
  };

  const themeIcon = () => {
    if (state.theme === 'dark') {
      // Moon
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      );
    }
    if (state.theme === 'light') {
      // Sun
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      );
    }
    // Auto / System monitor icon
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    );
  };

  const isAr = state.locale === 'ar';

  return (
    <header className={`sidecar-header ${isTab ? 'sidecar-header--tab' : 'sidecar-header--panel'}`} role="banner">
      {/* Start Section: New Chat action + Context Meter (or full brand if in Tab view) */}
      <div className="header-start">
        {isTab ? (
          <div className="header-brand">
            <div className="brand-icon" aria-hidden="true">
              <RovaiLogo size={26} animated />
            </div>
            <span className="brand-title" title="ROVAI">
              ROVAI
            </span>
          </div>
        ) : (
          /* Visually hidden for screen readers / test selectors while avoiding double logo in side panel */
          <span className="brand-title sr-only" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', border: 0 }}>
            ROVAI
          </span>
        )}

        <button
          className="header-new-chat-btn"
          onClick={handleClear}
          title={isAr ? 'بدء محادثة جديدة' : 'Start new conversation'}
          aria-label={isAr ? 'محادثة جديدة' : 'New conversation'}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span className="header-new-chat-label">{isAr ? 'محادثة جديدة' : 'New Chat'}</span>
        </button>

        <ContextMeter
          used={estimateTokens(state.messages.map((m) => m.content).join(''))}
          window={contextWindowFor(chatModelId)}
          locale={state.locale}
        />
      </div>

      {/* End Section: Export PDF, History, Theme, and Sleek More Options Menu */}
      <div className="header-actions" ref={menuRef}>
        {onExportPdf && (
          <button
            className="icon-button"
            data-testid="btn-export-pdf"
            onClick={onExportPdf}
            disabled={!state.messages.some((m) => !m.hidden && !m.ephemeral && m.content.trim())}
            title={isAr ? 'تصدير المحادثة PDF' : 'Export conversation as PDF'}
            aria-label={isAr ? 'تصدير المحادثة PDF' : 'Export conversation as PDF'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M12 18v-6" />
              <path d="m9 15 3 3 3-3" />
            </svg>
          </button>
        )}

        {onOpenHistory && (
          <button
            className="icon-button"
            onClick={onOpenHistory}
            title={isAr ? 'سجل المحادثات' : 'Conversation history'}
            aria-label="Conversation history"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3v5h5" />
              <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
              <path d="M12 7v5l4 2" />
            </svg>
          </button>
        )}

        <button
          className="icon-button"
          onClick={handleToggleTheme}
          title={`Current theme: ${state.theme}. Click to cycle`}
          aria-label="Toggle color theme"
        >
          {themeIcon()}
        </button>

        {/* Dedicated Quick Settings Button */}
        <button
          className="icon-button"
          id="btn-quick-settings"
          onClick={() => {
            if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
              chrome.runtime.openOptionsPage();
            }
          }}
          title={isAr ? 'الإعدادات' : 'Settings'}
          aria-label={isAr ? 'الإعدادات' : 'Settings'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>

        {/* More Options Menu (•••) */}
        <div className="header-more-container" style={{ position: 'relative' }}>
          <button
            className={`icon-button${menuOpen ? ' icon-button--active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            title={isAr ? 'المزيد من الخيارات' : 'More options'}
            aria-label="More options"
            aria-expanded={menuOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="1" />
              <circle cx="19" cy="12" r="1" />
              <circle cx="5" cy="12" r="1" />
            </svg>
          </button>

          {menuOpen && (
            <div
              className="header-dropdown-menu"
              role="menu"
              dir={isAr ? 'rtl' : 'ltr'}
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                right: 0,
                left: 'auto',
                zIndex: 9999,
              }}
            >
              <button
                className={`menu-item${translating ? ' menu-item--busy' : ''}`}
                onClick={handleTranslateToggle}
                role="menuitem"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={translating ? 'spin' : ''}>
                  <circle cx="12" cy="12" r="10" />
                  <path d="M2 12h20" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>
                  {translating
                    ? isAr
                      ? 'جارٍ الترجمة (اضغط للإلغاء)'
                      : 'Translating (click to cancel)'
                    : isAr
                      ? 'ترجم الصفحة للعامية'
                      : 'Translate page to Arabic'}
                </span>
              </button>

              {onExportPdf && (
                <button
                  className="menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportPdf();
                  }}
                  disabled={!state.messages.some((m) => !m.hidden && !m.ephemeral && m.content.trim())}
                  role="menuitem"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <path d="M12 18v-6" />
                    <path d="m9 15 3 3 3-3" />
                  </svg>
                  <span>{isAr ? 'تصدير المحادثة PDF' : 'Export conversation as PDF'}</span>
                </button>
              )}

              {onOpenTasks && (
                <button
                  className="menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTasks();
                  }}
                  role="menuitem"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <path d="M8 10h.01M12 10h.01M16 10h.01" />
                    <path d="M8 15h8" />
                  </svg>
                  <span>{isAr ? 'المهام النشطة والجدولة' : 'Tasks & Agents'}</span>
                </button>
              )}

              {onOpenFullscreen && (
                <button
                  className="menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenFullscreen();
                  }}
                  role="menuitem"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 3H3v6" />
                    <path d="M15 21h6v-6" />
                    <path d="M3 3l7 7" />
                    <path d="M21 21l-7-7" />
                  </svg>
                  <span>{isAr ? 'فتح في تبويب كامل' : 'Open in full tab'}</span>
                </button>
              )}

              <button
                className="menu-item"
                onClick={handleToggleLocale}
                role="menuitem"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 8 6 6" />
                  <path d="m4 14 6-6 2-3" />
                  <path d="M2 5h12" />
                  <path d="M7 2h1" />
                  <path d="m22 22-5-10-5 10" />
                  <path d="M14 18h6" />
                </svg>
                <span>{isAr ? 'Switch to English' : 'التبديل إلى العربية'}</span>
              </button>

              <div className="menu-divider" />

              <button
                className="menu-item"
                id="btn-settings"
                onClick={() => {
                  setMenuOpen(false);
                  if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
                    chrome.runtime.openOptionsPage();
                  }
                }}
                role="menuitem"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <span>{isAr ? 'الإعدادات' : 'Settings'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
