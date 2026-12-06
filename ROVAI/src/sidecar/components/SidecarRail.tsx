import React from 'react';

export interface SidecarRailProps {
  locale: 'ar' | 'en' | string;
  activeMode: 'chat' | 'history' | 'tasks' | 'palette';
  hasMessages: boolean;
  onNewChat: () => void;
  onSend: (prompt: string, opts?: { readOnly?: boolean }) => void | Promise<void>;
  onOpenPalette: () => void;
  onOpenHistory: () => void;
  onOpenTasks: () => void;
  onExportPdf: () => void;
  onOpenFullscreen?: () => void;
}

export const SidecarRail: React.FC<SidecarRailProps> = ({
  locale,
  activeMode,
  hasMessages,
  onNewChat,
  onSend,
  onOpenPalette,
  onOpenHistory,
  onOpenTasks,
  onExportPdf,
  onOpenFullscreen,
}) => {
  const isAr = locale === 'ar';
  const onSummarizePage = () => {
    void onSend(
      isAr
        ? 'لخّص الصفحة الحالية بنقاط واضحة ومنظمة.'
        : 'Summarize the current page into clear, structured key points.',
      { readOnly: true },
    );
  };
  const onTranslatePage = () => {
    void onSend(
      isAr
        ? 'ترجم المحتوى الرئيسي في الصفحة الحالية إلى العربية بأسلوب واضح وطبيعي.'
        : 'Translate the main content of the current page into clear, natural English.',
      { readOnly: true },
    );
  };
  const onWriteDraft = () => {
    const ta = document.querySelector('.message-textarea') as HTMLTextAreaElement | null;
    if (!ta) return;
    ta.focus();
    if (!ta.value.trim()) {
      const nativeSet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      nativeSet?.call(ta, isAr ? 'اكتب لي ' : 'Write ');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  const onOpenOptions = () => chrome.runtime?.openOptionsPage?.().catch(() => {});

  return (
    <aside
      className="sidecar-rail"
      aria-label={isAr ? 'شريط أدوات ROVAI السريع' : 'ROVAI quick tools'}
      data-testid="sidecar-rail"
    >
      <div className="sidecar-rail-group">
        <button
          type="button"
          className={`rail-btn${activeMode === 'chat' ? ' is-active' : ''}`}
          onClick={onNewChat}
          title={isAr ? 'محادثة جديدة (Chat)' : 'Chat / New conversation'}
          aria-label={isAr ? 'محادثة' : 'Chat'}
          data-testid="rail-chat"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </button>

        <button
          type="button"
          className="rail-btn"
          onClick={onSummarizePage}
          title={isAr ? 'ملخص الصفحة الحالية' : 'Summarize current page'}
          aria-label={isAr ? 'ملخص الصفحة' : 'Summarize page'}
          data-testid="rail-summarize"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
        </button>

        <button
          type="button"
          className="rail-btn"
          onClick={onTranslatePage}
          title={isAr ? 'ترجمة الصفحة' : 'Translate page'}
          aria-label={isAr ? 'ترجمة الصفحة' : 'Translate page'}
          data-testid="rail-translate"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 8 6 6" />
            <path d="m4 14 6-6 2-3" />
            <path d="M2 5h12" />
            <path d="M7 2h1" />
            <path d="m22 22-5-10-5 10" />
            <path d="M14 18h6" />
          </svg>
        </button>

        <button
          type="button"
          className="rail-btn"
          onClick={onWriteDraft}
          title={isAr ? 'كتابة وصياغة نص' : 'Write & draft'}
          aria-label={isAr ? 'كتابة' : 'Write'}
          data-testid="rail-write"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
        </button>

        <button
          type="button"
          className={`rail-btn${activeMode === 'palette' ? ' is-active' : ''}`}
          onClick={onOpenPalette}
          title={isAr ? 'المهارات والأوامر (⌘K)' : 'Skills & commands (⌘K)'}
          aria-label={isAr ? 'المهارات والأوامر' : 'Skills and commands'}
          data-testid="rail-skills"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
        </button>

        <div className="rail-divider" aria-hidden="true" />

        <button
          type="button"
          className={`rail-btn${activeMode === 'history' ? ' is-active' : ''}`}
          onClick={onOpenHistory}
          title={isAr ? 'سجل المحادثات' : 'Conversation history'}
          aria-label={isAr ? 'سجل المحادثات' : 'History'}
          data-testid="rail-history"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l4 2" />
          </svg>
        </button>

        <button
          type="button"
          className={`rail-btn${activeMode === 'tasks' ? ' is-active' : ''}`}
          onClick={onOpenTasks}
          title={isAr ? 'المهام المجدولة' : 'Scheduled tasks'}
          aria-label={isAr ? 'المهام' : 'Tasks'}
          data-testid="rail-tasks"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </button>
      </div>

      <div className="sidecar-rail-group sidecar-rail-bottom">
        <button
          type="button"
          className="rail-btn"
          onClick={onExportPdf}
          disabled={!hasMessages}
          title={isAr ? 'تصدير PDF' : 'Export conversation as PDF'}
          aria-label={isAr ? 'تصدير PDF' : 'Export PDF'}
          data-testid="rail-pdf"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </button>

        {onOpenFullscreen && (
          <button
            type="button"
            className="rail-btn"
            onClick={onOpenFullscreen}
            title={isAr ? 'فتح في تابة كاملة' : 'Open in full tab'}
            aria-label={isAr ? 'فتح في تابة كاملة' : 'Open full tab'}
            data-testid="rail-fullscreen"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </button>
        )}

        <button
          type="button"
          className="rail-btn"
          onClick={onOpenOptions}
          title={isAr ? 'الإعدادات' : 'Settings'}
          aria-label={isAr ? 'الإعدادات' : 'Settings'}
          data-testid="rail-settings"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </aside>
  );
};
