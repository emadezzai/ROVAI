import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { SelectionContext, QuoteComment } from '../state/types';
import { useConversation } from '../state/store';
import { t } from '../i18n';
import { FileUploadButton, ComputerTasksButton } from './TierGatedButtons';
import { VoiceButton } from '../../voice/components/VoiceButton';
import { useVoice } from '../hooks/useVoice';
import { usePageContext } from '../hooks/usePageContext';
import { SlashMenu, splitSlashSections } from './SlashMenu';
import { SkillSuggestions } from './SkillSuggestions';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';
import type { Skill } from '../../shared/skills/registry';
import { siteSkills } from '../../shared/skills/match';
import { isMutedOrigin, muteOrigin, originOfUrl } from '../../shared/skills/muted';
import type { Followup } from '../../shared/llm/followups';
import { FollowupChips } from './FollowupChips';
import { detectTextDirection } from '../lib/bidi';
import { useAutosuggest } from '../hooks/useAutosuggest';
import { getSettings } from '../../shared/storage/settings';

interface ComposerAttachment {
  id: string;
  dataUrl?: string;
  url?: string;
  name?: string;
}

export interface MessageInputProps {
  onSend: (
    text: string,
    opts?: { attachments?: ComposerAttachment[]; skillId?: string },
  ) => void;
  onCancel?: () => void;
  disabled?: boolean;
  isStreaming?: boolean;
  selection?: SelectionContext | null;
  onClearSelection?: () => void;
  placeholder?: string;
  skills?: Skill[];
  recentSlugs?: string[];
  activeSkill?: Skill | null;
  onSetSkill?: (id: string | null) => void;
  isEmptyChat?: boolean;
  tabUrl?: string;
  /** AI-proposed next steps, rendered directly above the composer. */
  followups?: Followup[];
  followupsLoading?: boolean;
  onPickFollowup?: (prompt: string) => void;
  /** Comments queued on quoted parts of the thread. */
  comments?: QuoteComment[];
  onRemoveComment?: (id: string) => void;
}

const SLASH_RE = /^\/([a-z0-9-]*)$/i;

export const MessageInput: React.FC<MessageInputProps> = ({
  onSend,
  onCancel,
  disabled = false,
  isStreaming = false,
  selection = null,
  onClearSelection,
  placeholder,
  skills = [],
  recentSlugs = [],
  activeSkill = null,
  onSetSkill,
  isEmptyChat = false,
  tabUrl,
  followups = [],
  followupsLoading = false,
  onPickFollowup,
  comments = [],
  onRemoveComment,
}) => {
  const { state } = useConversation();
  const locale = state.locale || 'ar';
  const isAr = locale === 'ar';
  const page = usePageContext(isAr ? 'ar' : 'en', state.selection?.text, true);
  const effectivePlaceholder = selection
    ? isAr
      ? 'اسأل عن النص المختار، أو اختر إجراء تحت…'
      : 'Ask about the selected text, or pick an action…'
    : placeholder || t('inputPlaceholder', locale);

  const SELECTION_ACTIONS: Array<{ label: string; prompt: string }> = isAr
    ? [
        { label: 'اشرح', prompt: 'اشرح النص المختار ببساطة.' },
        { label: 'لخّص', prompt: 'لخّص النص المختار في نقط قصيرة.' },
        { label: 'ترجم', prompt: 'ترجم النص المختار.' },
      ]
    : [
        { label: 'Explain', prompt: 'Explain the selected text simply.' },
        { label: 'Summarize', prompt: 'Summarize the selected text in short bullets.' },
        { label: 'Translate', prompt: 'Translate the selected text.' },
      ];

  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Region captures come back from the SW as SCREENSHOT_ATTACHED once the
  // user finishes drawing on the page — append them as composer attachments.
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const listener = (msg: { type?: string; payload?: { dataUrl?: string } }) => {
      if (msg?.type === 'SCREENSHOT_ATTACHED' && msg.payload?.dataUrl) {
        setAttachments((prev) => [
          ...prev,
          { id: `shot-${Date.now()}`, dataUrl: msg.payload!.dataUrl, name: 'Region capture' },
        ]);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const startRegionCapture = useCallback(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime
      .sendMessage({ type: 'CAPTURE_PARTIAL_SCREENSHOT', payload: {} })
      .catch(() => {});
  }, []);

  // Slash-command menu state
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashIndex, setSlashIndex] = useState(0);
  const suggestions = useAutosuggest(value, !slashOpen && !disabled);

  const syncSlash = useCallback((next: string) => {
    const m = next.match(SLASH_RE);
    if (m) {
      setSlashOpen(true);
      setSlashQuery(m[1]);
      setSlashIndex(0);
    } else {
      setSlashOpen(false);
    }
  }, []);

  const pickSkill = useCallback(
    (skill: Skill) => {
      onSetSkill?.(skill.id);
      setValue('');
      setSlashOpen(false);
      textareaRef.current?.focus();
    },
    [onSetSkill],
  );

  const addFiles = useCallback((files: Iterable<File>) => {
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const reader = new FileReader();
      reader.onload = () => {
        setAttachments((prev) =>
          prev.length >= 6
            ? prev
            : [
                ...prev,
                {
                  id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  dataUrl: String(reader.result),
                  name: file.name,
                },
              ],
        );
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const addFromTransfer = useCallback(
    (dt: DataTransfer) => {
      if (dt.files && dt.files.length) {
        addFiles(Array.from(dt.files));
        return;
      }
      // Image dragged from a web page comes as a URL.
      const uri = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
      const html = dt.getData('text/html') || '';
      let src = '';
      if (/^https?:\/\/\S+\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i.test(uri.trim())) {
        src = uri.trim().split('\n')[0];
      } else {
        const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (m) src = m[1];
      }
      if (src) {
        setAttachments((prev) =>
          prev.length >= 6
            ? prev
            : [...prev, { id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, url: src }],
        );
      }
    },
    [addFiles],
  );

  // Auto-resize textarea
  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.min(el.scrollHeight, 160);
    el.style.height = `${Math.max(28, newHeight)}px`;
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  // Global shortcut: Cmd+K or Ctrl+K to focus textarea
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        textareaRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length) addFiles(images);
    const other = files.find((f) => !f.type.startsWith('image/'));
    if (other) {
      setValue((prev) => (prev ? `${prev}\n[File: ${other.name}]` : `Analyze file: ${other.name}`));
    }
    textareaRef.current?.focus();
    e.target.value = '';
  };

  const handleComputerTasks = () => {
    setValue((prev) => {
      if (prev.startsWith('/agent ')) return prev;
      return prev ? `/agent ${prev}` : '/agent ';
    });
    textareaRef.current?.focus();
  };

  // Text already in the box when dictation started — the transcript is appended
  // to it instead of overwriting it.
  const voiceBaseRef = useRef('');
  const [voicePtt, setVoicePtt] = useState(false);
  useEffect(() => {
    getSettings()
      .then((s) => setVoicePtt(s.voiceMode === 'push-to-talk'))
      .catch(() => {});
  }, []);

  const voice = useVoice({
    locale: isAr ? 'ar' : 'en',
    mode: 'dictation',
    onTranscript: (text) => {
      const base = voiceBaseRef.current;
      setValue(base ? `${base} ${text}` : text);
      textareaRef.current?.focus();
    },
  });

  // Snapshot / clear the base text as dictation starts and stops. `value` is
  // read intentionally at the transition, so it is not in the dep list.
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    if (voice.active) {
      if (!voiceBaseRef.current) voiceBaseRef.current = valueRef.current.trim();
    } else {
      voiceBaseRef.current = '';
    }
  }, [voice.active]);

  // The Toggle-Voice keyboard command fires this from App.
  useEffect(() => {
    const onToggle = () => voice.toggle();
    window.addEventListener('rovai:toggle-voice', onToggle);
    return () => window.removeEventListener('rovai:toggle-voice', onToggle);
  }, [voice]);

  const handleSend = () => {
    const trimmed = value.trim();
    // Queued comments are a message on their own — they can be sent with no text.
    if (
      (!trimmed && attachments.length === 0 && !activeSkill && comments.length === 0) ||
      disabled
    ) {
      return;
    }
    onSend(trimmed, {
      ...(attachments.length ? { attachments } : {}),
      ...(activeSkill ? { skillId: activeSkill.id } : {}),
    });
    setValue('');
    setAttachments([]);
    setSlashOpen(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      // Sending must not cost the caret: the user keeps typing the follow-up
      // while the answer streams in above.
      textareaRef.current.focus();
    }
  };

  const effectiveTabUrl = tabUrl ?? page.url;
  const siteOrigin = useMemo(() => originOfUrl(effectiveTabUrl), [effectiveTabUrl]);
  const siteMatches = useMemo(
    () =>
      siteSkills(skills, effectiveTabUrl)
        .here.filter((s) => s.invocation !== 'agent' && s.suggest !== false)
        .slice(0, 2),
    [skills, effectiveTabUrl],
  );
  const [siteMuted, setSiteMuted] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!siteOrigin) {
      setSiteMuted(false);
      return;
    }
    void isMutedOrigin(siteOrigin).then((m) => {
      if (alive) setSiteMuted(m);
    });
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local' || !changes['skills.mutedOrigins']) return;
      void isMutedOrigin(siteOrigin).then((m) => {
        if (alive) setSiteMuted(m);
      });
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [siteOrigin]);

  const showSiteSuggestions =
    isEmptyChat &&
    !value.trim() &&
    !activeSkill &&
    !slashOpen &&
    !isStreaming &&
    !siteMuted &&
    siteMatches.length > 0;

  const handleRunSuggestedSkill = useCallback(
    (skill: Skill) => {
      onSend('', { skillId: skill.id });
    },
    [onSend],
  );

  const handleMuteSite = useCallback(() => {
    if (!siteOrigin) return;
    setSiteMuted(true);
    void muteOrigin(siteOrigin);
  }, [siteOrigin]);

  useEffect(() => {
    if (!showSiteSuggestions) return;
    const onShortcut = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      let idx = -1;
      if (e.key === '1' || e.code === 'Digit1') idx = 0;
      else if (e.key === '2' || e.code === 'Digit2') idx = 1;
      if (idx < 0 || !siteMatches[idx]) return;
      e.preventDefault();
      handleRunSuggestedSkill(siteMatches[idx]);
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [showSiteSuggestions, siteMatches, handleRunSuggestedSkill]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen) {
      const list = splitSlashSections(skills, slashQuery, recentSlugs, effectiveTabUrl).ordered;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (list.length ? (i + 1) % list.length : 0));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (list.length ? (i - 1 + list.length) % list.length : 0));
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && list[slashIndex]) {
        e.preventDefault();
        pickSkill(list[slashIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashOpen(false);
        setValue('');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  };

  const onDragEnter = (e: React.DragEvent) => {
    if (e.dataTransfer?.types?.some((t) => t === 'Files' || t.startsWith('text/'))) {
      dragDepth.current += 1;
      setDropping(true);
    }
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const onDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropping(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDropping(false);
    if (e.dataTransfer) addFromTransfer(e.dataTransfer);
  };

  return (
    <div className="message-input-container">
      {!isStreaming && onPickFollowup && (
        <FollowupChips
          suggestions={followups}
          loading={followupsLoading}
          locale={isAr ? 'ar' : 'en'}
          onPick={onPickFollowup}
        />
      )}

      {comments.length > 0 && (
        <div className="comment-chips" dir="auto" data-testid="comment-chips">
          {comments.map((c) => (
            <div className="comment-chip" key={c.id}>
              <span className="comment-chip-quote" title={c.quote}>
                “{c.quote}”
              </span>
              <span className="comment-chip-note" title={c.comment}>
                {c.comment}
              </span>
              {onRemoveComment && (
                <button
                  type="button"
                  className="selection-clear-btn"
                  onClick={() => onRemoveComment(c.id)}
                  title={isAr ? 'إزالة التعليق' : 'Remove comment'}
                  aria-label={isAr ? 'إزالة التعليق' : 'Remove comment'}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Active-tab context indicator */}
      {page.title && !selection && !activeSkill && (
        <div
          className="context-chip"
          dir="auto"
          title={page.url}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            color: 'var(--fg-secondary, #888)',
            padding: '2px 8px',
            overflow: 'hidden',
          }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span style={{ whiteSpace: 'nowrap' }}>{isAr ? 'شايف الصفحة دي:' : 'Using this page:'}</span>
          <span
            style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {page.title}
          </span>
        </div>
      )}

      {/* Captured Selection Banner */}
      {selection && (
        <div className="selection-chip" dir="auto">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <span className="selection-text">{selection.text}</span>
          </div>
          {onClearSelection && (
            <button
              className="selection-clear-btn"
              onClick={onClearSelection}
              title={state.locale === 'ar' ? 'إلغاء التحديد' : 'Remove selection'}
              aria-label="Remove selection context"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Quick actions for the selected text */}
      {selection && !isStreaming && (
        <div
          className="selection-actions"
          dir="auto"
          style={{ display: 'flex', gap: 6, padding: '0 8px 4px', flexWrap: 'wrap' }}
        >
          {SELECTION_ACTIONS.map((a) => (
            <button
              key={a.label}
              type="button"
              className="secondary-btn"
              style={{ fontSize: 12, padding: '3px 10px' }}
              onClick={() => onSend(a.prompt)}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Active skill chip */}
      {activeSkill && (
        <div className="skill-chip" dir="auto">
          <span className="skill-chip-icon" aria-hidden="true">
            <SkillIcon k={activeSkill.icon} size={14} />
          </span>
          <span className="skill-chip-label">
            /{activeSkill.slug} · {activeSkill.name}
          </span>
          <button
            className="selection-clear-btn"
            onClick={() => onSetSkill?.(null)}
            title={state.locale === 'ar' ? 'إزالة المهارة' : 'Remove skill'}
            aria-label="Remove skill"
          >
            ✕
          </button>
        </div>
      )}

      {/* Site-scoped suggestions (016) */}
      {showSiteSuggestions && (
        <SkillSuggestions
          tabUrl={effectiveTabUrl}
          suggestions={siteMatches}
          muted={siteMuted}
          onRunSkill={handleRunSuggestedSkill}
          onMuteSite={handleMuteSite}
        />
      )}

      {/* Claude Floating Composer Box */}
      <div
        className={`input-box-wrapper${dropping ? ' dropping' : ''}`}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {slashOpen && (
          <SlashMenu
            query={slashQuery}
            skills={skills}
            recentSlugs={recentSlugs}
            tabUrl={effectiveTabUrl}
            activeIndex={slashIndex}
            locale={locale === 'ar' ? 'ar' : 'en'}
            onHover={setSlashIndex}
            onPick={pickSkill}
            onCreateSkill={(slug) => {
              setSlashOpen(false);
              if (typeof chrome !== 'undefined' && chrome.storage?.session) {
                chrome.storage.session.set({ pendingCreateSkillSlug: slug }).catch(() => {});
              }
              if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
                void chrome.tabs.create({ url: `${chrome.runtime.getURL('src/options/options.html')}#skills` });
              }
            }}
          />
        )}

        {!slashOpen && suggestions.length > 0 && (
          <div className="autosuggest-menu" role="listbox" data-testid="autosuggest-menu">
            {suggestions.map((s) => (
              <button
                key={s.url}
                type="button"
                role="option"
                aria-selected="false"
                className="autosuggest-item"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setValue(s.url);
                  textareaRef.current?.focus();
                }}
              >
                <span className="autosuggest-title">{s.title}</span>
                <span className="autosuggest-url">{s.url}</span>
                <span className="autosuggest-source">{s.source}</span>
              </button>
            ))}
          </div>
        )}

        {attachments.length > 0 && (
          <div className="composer-attachments">
            {attachments.map((att) => (
              <div className="composer-attachment" key={att.id}>
                <img src={att.dataUrl || att.url} alt={att.name || 'attachment'} />
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  aria-label="Remove attachment"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          className="message-textarea"
          dir={detectTextDirection(value)}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            syncSlash(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={effectivePlaceholder}
          disabled={disabled}
          rows={1}
          aria-label="Message input"
        />

        {(voice.active || voice.error) && (
          <div
            className="voice-live-line"
            style={{
              fontSize: 12,
              padding: '4px 8px',
              color: voice.error ? 'var(--danger, #ef4444)' : 'var(--fg-secondary, #888)',
              display: 'flex',
              gap: 6,
              alignItems: 'center',
            }}
          >
            <span style={{ fontWeight: 600 }}>
              {voice.error
                ? isAr
                  ? 'خطأ في الصوت'
                  : 'Voice error'
                : isAr
                  ? 'بسمعك…'
                  : 'Listening…'}
            </span>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {voice.error || ''}
            </span>
          </div>
        )}

        <div className="input-toolbar">
          <div className="toolbar-left">
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              onChange={handleFileChange}
              accept="image/*,.txt,.md,.pdf,.json"
            />
            <FileUploadButton onClick={() => fileInputRef.current?.click()} />
            <button
              type="button"
              className="composer-icon-btn"
              onClick={startRegionCapture}
              title={isAr ? 'التقط جزء من الصفحة' : 'Capture a page region'}
              aria-label={isAr ? 'التقط جزء من الصفحة' : 'Capture a page region'}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                <rect x="8" y="8" width="8" height="8" rx="1" strokeDasharray="3 2" />
              </svg>
            </button>
            <VoiceButton
              state={voice.state}
              onToggle={voice.toggle}
              pushToTalk={voicePtt}
              onPressStart={voice.start}
              onPressEnd={voice.stop}
            />
            <ComputerTasksButton onClick={handleComputerTasks} />

            <span className="input-shortcut-hint">
              {t('focusShortcut', locale)}
            </span>
          </div>

          <div className="toolbar-right">
            {isStreaming ? (
              <button
                type="button"
                className="send-button stop"
                onClick={onCancel}
                title={t('stop', locale)}
                aria-label="Stop response"
              >
                {/* Square stop icon */}
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="4" y="4" width="16" height="16" rx="2" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                className="send-button"
                onClick={handleSend}
                disabled={
                  disabled ||
                  (!value.trim() &&
                    attachments.length === 0 &&
                    !activeSkill &&
                    comments.length === 0)
                }
                title={`${t('send', locale)} (Enter)`}
                aria-label="Send message"
              >
                {/* Claude circular send up-arrow icon */}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="19" x2="12" y2="5" />
                  <polyline points="5 12 12 5 19 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
