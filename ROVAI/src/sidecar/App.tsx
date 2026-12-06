import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import { ConversationProvider, useConversation } from './state/store';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from '../shared/ui/ToastProvider';
import { Header } from './components/Header';
import { SidecarRail } from './components/SidecarRail';
import { MessageList } from './components/MessageList';
import { MessageInput } from './components/MessageInput';
import { HistoryDrawer } from './components/HistoryDrawer';
import { TasksPanel } from './components/TasksPanel';
import { CommandPalette, type PaletteAction } from './components/CommandPalette';
import { AgentQuestion } from './components/AgentQuestion';
import { SkillPanels } from './components/SkillPanels';
import { CourseDocumentView } from './components/CourseDocumentView';
import { useSession } from './hooks/useSession';
import { useStreaming } from './hooks/useStreaming';
import { useSelection } from './hooks/useSelection';
import { useHistory, durableHistoryMessages, type HistoryEntry } from './hooks/useHistory';
import { exportConversationToPdf } from '../shared/export/open-pdf';
import { useSkills } from './hooks/useSkills';
import { useFollowups } from './hooks/useFollowups';
import { useStudyBridge, type SendFn } from './hooks/useStudyBridge';
import { useStreamEvents } from './hooks/useStreamEvents';
import { useResultsDeepLink } from './hooks/useResultsDeepLink';
import { useSend } from './hooks/useSend';
import { readSurface, fullscreenUrl } from './lib/surface';
import { getSettings } from '../shared/storage/settings';
import { syncNow } from '../shared/sync/folder';
import { sendToSW, MSG } from './ipc';
import { isMatchingShortcut } from '../shared/shortcuts/handler';
import './styles/global.css';
import './styles/components.css';

function SidecarMain() {
  const { state, dispatch } = useConversation();
  const { handleStreamEvent, startAssistantMessage, cancelStream } = useStreaming();
  const { selection, clearSelection } = useSelection();
  const { hasApiKey } = useSession();
  const [surfaceInfo] = useState(() => readSurface());
  const isTab = surfaceInfo.surface === 'tab';

  const handleSendRef = useRef<SendFn | null>(null);
  const sendPortRef = useRef<(msg: unknown) => void>(() => {});
  const activeTabIdRef = useRef<number | null>(null);
  useEffect(() => {
    activeTabIdRef.current = state.activeTabId;
  }, [state.activeTabId]);

  const messagesRef = useRef(state.messages);
  useEffect(() => {
    messagesRef.current = state.messages;
  }, [state.messages]);

  const conversationIdRef = useRef(state.conversationId);
  conversationIdRef.current = state.conversationId;

  const { persist, load, list } = useHistory();
  const [showHistory, setShowHistory] = useState(false);
  const [showTasks, setShowTasks] = useState(false);
  const [tasksTab, setTasksTab] = useState<'tasks' | 'results'>('tasks');
  const [highlightRunId, setHighlightRunId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [streamCapError, setStreamCapError] = useState<string | null>(null);
  const [interrupted, setInterrupted] = useState(false);
  const lastQuestionRef = useRef<string>('');
  const [paletteConversations, setPaletteConversations] = useState<HistoryEntry[]>([]);

  const handleReviewRun = useResultsDeepLink(dispatch, setShowTasks, setTasksTab, setHighlightRunId);

  useEffect(() => {
    const convId = state.conversationId;
    if (!convId) return;
    sendToSW({ type: MSG.CHAT_INFLIGHT_STATUS, payload: { conversationId: convId } })
      .then((res) => {
        if ((res as { interrupted?: boolean } | undefined)?.interrupted) {
          setInterrupted(true);
        }
      })
      .catch(() => {});
  }, [state.conversationId]);

  const switchToTab = useCallback(
    (tabId: number | undefined | null) => {
      if (typeof tabId === 'number') {
        dispatch({ type: 'SWITCH_TAB', payload: { tabId } });
      }
    },
    [dispatch],
  );

  useEffect(() => {
    if (isTab || typeof chrome === 'undefined' || !chrome.tabs) return;
    const qsTab = new URLSearchParams(window.location.search).get('tabId');
    if (qsTab && /^\d+$/.test(qsTab)) {
      if (messagesRef.current.length === 0) switchToTab(Number(qsTab));
      return;
    }
    chrome.tabs
      .query({ active: true, lastFocusedWindow: true })
      .then(async ([tab]) => {
        if (tab?.id != null && !tab.url?.startsWith('chrome-extension://')) {
          if (messagesRef.current.length === 0) switchToTab(tab.id);
          return;
        }
        const webTabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }).catch(() => []);
        if (webTabs.length) {
          webTabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
          if (webTabs[0]?.id != null && messagesRef.current.length === 0) {
            switchToTab(webTabs[0].id);
          }
        }
      })
      .catch(() => {});
  }, [switchToTab, isTab]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isMatchingShortcut(e, 'Cmd+I', 'Ctrl+I')) {
        e.preventDefault();
        (document.querySelector('.message-textarea') as HTMLTextAreaElement | null)?.focus();
      } else if (isMatchingShortcut(e, 'Cmd+N', 'Ctrl+N')) {
        e.preventDefault();
        const prevConvId = conversationIdRef.current;
        const newId = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        dispatch({ type: 'NEW_CONVERSATION', payload: { id: newId } });
        const tabId = activeTabIdRef.current;
        sendToSW({
          type: MSG.NEW_CHAT,
          payload: {
            ...(tabId != null ? { tabId } : {}),
            ...(prevConvId ? { conversationId: prevConvId } : {}),
          },
        }).catch(() => {});
      } else if (isMatchingShortcut(e, 'Cmd+K', 'Ctrl+K')) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dispatch]);

  useEffect(() => {
    const id = state.conversationId;
    if (!id || state.messages.length === 0 || state.isStreaming) return;
    const timer = setTimeout(() => {
      persist(id, state.messages).catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [state.conversationId, state.messages, state.isStreaming, persist]);

  const study = useStudyBridge({
    dispatch,
    activeTabIdRef,
    messagesRef,
    conversationIdRef,
    isStreaming: state.isStreaming,
    cancelStream,
    sendPortMessage: useCallback((msg: unknown) => sendPortRef.current(msg), []),
    handleSendRef,
  });

  const handleNewChat = useCallback(() => {
    study.pauseCourseOnLeaveRef.current?.();
    const prevConvId = conversationIdRef.current;
    const newId = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    dispatch({ type: 'NEW_CONVERSATION', payload: { id: newId } });
    const tabId = activeTabIdRef.current;
    sendToSW({
      type: MSG.NEW_CHAT,
      payload: {
        ...(tabId != null ? { tabId } : {}),
        ...(prevConvId ? { conversationId: prevConvId } : {}),
      },
    }).catch(() => {});
  }, [dispatch, study.pauseCourseOnLeaveRef]);

  const handleSelectConversation = useCallback(
    async (id: string) => {
      if (id !== conversationIdRef.current) {
        study.pauseCourseOnLeaveRef.current?.();
        const currentId = conversationIdRef.current;
        if (currentId) await persist(currentId, messagesRef.current);
      }
      const messages = await load(id);
      if (messages) dispatch({ type: 'LOAD_CONVERSATION', payload: { id, messages } });
    },
    [dispatch, load, persist, study.pauseCourseOnLeaveRef],
  );

  const { sendPortMessage } = useStreamEvents({
    dispatch,
    locale: state.locale,
    selection,
    messagesRef,
    conversationIdRef,
    handleSendRef,
    startVideoRef: study.startVideoRef,
    restoreVideoSessionRef: study.restoreVideoSessionRef,
    handleNewChat,
    handleSelectConversation,
    handleStreamEvent,
    setInterrupted,
  });
  sendPortRef.current = sendPortMessage;

  useEffect(() => {
    if (paletteOpen) {
      list().then(setPaletteConversations).catch(() => setPaletteConversations([]));
    }
  }, [paletteOpen, list]);

  const { skills, recentSlugs } = useSkills();
  const activeSkill = skills.find((s) => s.id === state.activeSkillId) || null;
  const setSkill = useCallback(
    (id: string | null) => dispatch({ type: 'SET_ACTIVE_SKILL', payload: { id } }),
    [dispatch],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    getSettings()
      .then((s) => {
        if (cancelled || !s.syncEnabled || !s.syncAuto) return;
        syncNow().catch(() => {});
        timer = setInterval(() => syncNow().catch(() => {}), 60_000);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, []);

  const restoredRef = useRef(false);
  useEffect(() => {
    const id = surfaceInfo.conversationId;
    if (!isTab || !id || restoredRef.current) return;
    restoredRef.current = true;
    load(id)
      .then((messages) => {
        if (messages?.length) {
          dispatch({ type: 'LOAD_CONVERSATION', payload: { id, messages } });
        }
      })
      .catch(() => {});
  }, [isTab, surfaceInfo.conversationId, load, dispatch]);

  const handleOpenFullscreen = useCallback(async () => {
    const id = state.conversationId;
    if (id && state.messages.length) {
      await persist(id, state.messages).catch(() => {});
    }
    const url = fullscreenUrl(id);
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url, active: true }).catch(() => {});
    } else {
      window.open(url, '_blank');
    }
  }, [state.conversationId, state.messages, persist]);

  const { handleSend, handleCancel, handlePromptAnswer, handlePromptDismiss, handleAddComment } =
    useSend({
      dispatch,
      locale: state.locale,
      hasApiKey,
      activeSkillId: state.activeSkillId,
      comments: state.comments,
      selection,
      skills,
      activeTabIdRef,
      conversationIdRef,
      lastQuestionRef,
      clearSelection,
      startAssistantMessage,
      cancelStream,
      sendPortMessage,
      setStreamCapError,
      setInterrupted,
    });
  handleSendRef.current = handleSend;

  const followups = useFollowups(state.messages, state.isStreaming, state.locale, state.activeTabId);
  const handlePickFollowup = useCallback((prompt: string) => {
    void handleSendRef.current?.(prompt);
  }, []);
  const handleChangeSkill = useCallback(
    (messageId: string, picked: (typeof skills)[number] | null) => {
      const msgs = messagesRef.current;
      const idx = msgs.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      let userQuestion = lastQuestionRef.current;
      for (let i = idx - 1; i >= 0; i--) {
        if (msgs[i].role === 'user') {
          userQuestion = msgs[i].content;
          break;
        }
      }
      if (!userQuestion) return;
      void handleSendRef.current?.(userQuestion, {
        replaceTurnOf: messageId,
        skillId: picked ? picked.id : undefined,
        explicitNoSkill: picked === null,
      });
    },
    [],
  );
  const handleRemoveComment = useCallback(
    (id: string) => dispatch({ type: 'REMOVE_COMMENT', payload: { id } }),
    [dispatch],
  );

  const handleExportPdf = useCallback(() => {
    const durable = durableHistoryMessages(state.messages).filter((m) => m.content.trim());
    if (durable.length === 0) return;
    void exportConversationToPdf({
      locale: state.locale,
      turns: durable.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
      })),
    });
  }, [state.messages, state.locale]);

  const isAr = state.locale === 'ar';
  const paletteActions = useMemo<PaletteAction[]>(
    () => [
      { id: 'new-chat', label: isAr ? 'محادثة جديدة' : 'New chat', hint: 'Ctrl+N' },
      { id: 'export-pdf', label: isAr ? 'تصدير المحادثة PDF' : 'Export conversation as PDF' },
      { id: 'history', label: isAr ? 'سجل المحادثات' : 'Conversation history' },
      { id: 'toggle-voice', label: isAr ? 'تشغيل/إيقاف الصوت' : 'Toggle voice', hint: 'Ctrl+Shift+L' },
      { id: 'open-options', label: isAr ? 'الإعدادات' : 'Open settings' },
      { id: 'fullscreen', label: isAr ? 'فتح في تاب كامل' : 'Open fullscreen' },
    ],
    [isAr],
  );

  const handlePaletteAction = useCallback(
    (id: string) => {
      switch (id) {
        case 'new-chat': handleNewChat(); break;
        case 'export-pdf': handleExportPdf(); break;
        case 'history': setShowHistory(true); break;
        case 'toggle-voice': sendToSW({ type: 'TOGGLE_VOICE' }).catch(() => {}); break;
        case 'open-options': chrome.runtime?.openOptionsPage?.().catch(() => {}); break;
        case 'fullscreen': void handleOpenFullscreen(); break;
      }
    },
    [handleNewChat, handleExportPdf, handleOpenFullscreen],
  );

  const hasExportableMessages = state.messages.some((m) => !m.hidden && !m.ephemeral && m.content.trim());
  const activeRailMode = paletteOpen ? 'palette' : showHistory ? 'history' : showTasks ? 'tasks' : 'chat';

  return (
    <div className={`sidecar${isTab ? ' sidecar--tab' : ''}`} data-surface={surfaceInfo.surface} data-testid="sidecar-root">
      <div className="sidecar-workspace">
      <Header
        onNewChat={handleNewChat}
        onOpenHistory={() => setShowHistory(true)}
        onOpenTasks={() => setShowTasks((v) => !v)}
        onOpenFullscreen={isTab ? undefined : handleOpenFullscreen}
        onExportPdf={handleExportPdf}
        isTab={isTab}
      />
      <TasksPanel
        open={showTasks}
        locale={state.locale}
        initialTab={tasksTab}
        highlightRunId={highlightRunId}
        onReviewRun={handleReviewRun}
        onClose={() => setShowTasks(false)}
      />
      {study.videoSession &&
        (!study.videoSession.conversationId || study.videoSession.conversationId === state.conversationId) && (
        <CourseDocumentView
          session={study.videoSession}
          messages={state.messages}
          onPause={study.pauseVideo}
          onResume={study.resumeVideo}
          onRetry={study.retryVideoChapter}
          onStop={study.stopVideo}
        />
      )}
      <HistoryDrawer
        open={showHistory}
        locale={state.locale}
        activeId={state.conversationId}
        onClose={() => setShowHistory(false)}
        onSelect={handleSelectConversation}
        onNew={handleNewChat}
      />
      <CommandPalette
        open={paletteOpen}
        locale={state.locale}
        conversations={paletteConversations}
        skills={skills}
        actions={paletteActions}
        onClose={() => setPaletteOpen(false)}
        onSelectConversation={handleSelectConversation}
        onPickSkill={(skill) => setSkill(skill.id)}
        onAction={handlePaletteAction}
      />
      {interrupted && (
        <div className="stream-interrupted" data-testid="stream-interrupted" role="alert" aria-live="polite">
          <span>{state.locale === 'ar' ? 'انقطع الرد — أعد المحاولة' : 'Answer interrupted'}</span>
          <button
            type="button"
            className="stream-retry-btn"
            data-testid="stream-retry"
            onClick={() => {
              setInterrupted(false);
              if (lastQuestionRef.current) void handleSend(lastQuestionRef.current);
            }}
          >
            {state.locale === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}
      {streamCapError && (
        <div className="stream-cap-error" data-testid="stream-cap-error" role="alert">
          {streamCapError}
        </div>
      )}
      <MessageList
        messages={state.messages}
        isLoading={state.isStreaming}
        onSelectSuggestion={(prompt, opts) => handleSend(prompt, opts)}
        locale={state.locale}
        onAddComment={handleAddComment}
        onRunStep={handleSend}
        skills={skills}
        onChangeSkill={handleChangeSkill}
        onChainSkill={(skillId, rowsJson, truncatedCount) => {
          const note =
            truncatedCount > 0
              ? `Process rows (truncated ${truncatedCount} rows over 64 KB limit)`
              : 'Process rows from previous table';
          void handleSend(note, { skillId, skillArgs: { rows: rowsJson } });
        }}
      />
      <SkillPanels
        state={state}
        dispatch={dispatch}
        lastQuestion={lastQuestionRef.current}
        onSend={handleSend}
      />
      {state.pendingPrompt && (
        <AgentQuestion
          pendingPrompt={state.pendingPrompt}
          locale={state.locale}
          onAnswer={handlePromptAnswer}
          onDismiss={handlePromptDismiss}
        />
      )}
      <MessageInput
        onSend={handleSend}
        onCancel={handleCancel}
        disabled={false}
        isStreaming={state.isStreaming}
        selection={state.selection}
        onClearSelection={clearSelection}
        skills={skills}
        recentSlugs={recentSlugs}
        activeSkill={activeSkill}
        onSetSkill={setSkill}
        isEmptyChat={state.messages.length === 0}
        followups={followups.suggestions}
        followupsLoading={followups.loading}
        onPickFollowup={handlePickFollowup}
        comments={state.comments}
        onRemoveComment={handleRemoveComment}
      />
      </div>
      <SidecarRail
        locale={state.locale}
        activeMode={activeRailMode}
        hasMessages={hasExportableMessages}
        onNewChat={handleNewChat}
        onSend={handleSend}
        onOpenPalette={() => setPaletteOpen((v) => !v)}
        onOpenHistory={() => setShowHistory((v) => !v)}
        onOpenTasks={() => setShowTasks((v) => !v)}
        onExportPdf={handleExportPdf}
        onOpenFullscreen={isTab ? undefined : handleOpenFullscreen}
      />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <ConversationProvider>
          <SidecarMain />
        </ConversationProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
