import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Greeting } from './components/Greeting';
import { BackgroundGradient } from './components/BackgroundGradient';
import { SearchBox } from './components/SearchBox';
import { SuggestionChips } from './components/SuggestionChips';
import { SiteShortcuts } from './components/SiteShortcuts';
import { ChatThread, type NtpChatMsg } from './components/ChatThread';
import { HistorySidebar } from './components/HistorySidebar';
import {
  getThemePreference,
  setThemePreference,
  getOwnTabId,
  connectNtpStream,
  askAssistant,
  toNavigableUrl,
} from './ipc';
import { MSG } from '../shared/ipc/types';
import { exportConversationToPdf } from '../shared/export/open-pdf';
import {
  listConversations,
  getConversation,
  saveConversation,
  deleteConversation,
} from '../shared/storage/conversations';
import type { Conversation } from '../shared/storage/schemas';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  // null = landing layout; an array = chat mode on this page.
  const [messages, setMessages] = useState<NtpChatMsg[] | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const tabIdRef = useRef<number | undefined>(undefined);
  const messagesRef = useRef<NtpChatMsg[] | null>(null);
  const conversationIdRef = useRef<string | null>(null);
  const createdAtRef = useRef<number>(0);
  messagesRef.current = messages;

  useEffect(() => {
    const resolve = () =>
      getThemePreference().then((t) => {
        setTheme(t);
        document.documentElement.setAttribute('data-theme', t);
      });
    resolve();
    // Follow the OS when the user has not picked an explicit theme
    // (getThemePreference falls back to prefers-color-scheme in that case).
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = () => resolve();
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    setThemePreference(nextTheme);
  };

  useEffect(() => {
    getOwnTabId().then((id) => {
      tabIdRef.current = id;
    });
  }, []);

  const refreshConversations = useCallback(() => {
    listConversations({ limit: 80, surface: 'ntp' })
      .then(setConversations)
      .catch(() => {});
  }, []);

  useEffect(refreshConversations, [refreshConversations]);

  // Persist the current thread into the shared conversations store — the same
  // IndexedDB the sidecar's history drawer reads — so NTP chats show up in the
  // sidebar next to panel ones.
  useEffect(() => {
    if (streaming || !messages?.length) return;
    const durable = messages.filter((m) => m.content.trim());
    if (!durable.length) return;
    if (!conversationIdRef.current) {
      conversationIdRef.current = `ntp-${Date.now()}`;
      createdAtRef.current = Date.now();
      setActiveConvId(conversationIdRef.current);
    }
    const id = conversationIdRef.current;
    const firstUser = durable.find((m) => m.role === 'user');
    const autoTitle = (firstUser?.content || 'New conversation')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    void (async () => {
      try {
        const existing = await getConversation(id);
        await saveConversation({
          id,
          title: existing?.customTitle ?? autoTitle,
          customTitle: existing?.customTitle,
          createdAt: existing?.createdAt ?? createdAtRef.current,
          updatedAt: Date.now(),
          pinned: existing?.pinned ?? false,
          messages: durable.map((m, i) => ({
            id: `${id}-m${i}`,
            role: m.role,
            content: m.content,
            timestamp: createdAtRef.current + i,
          })),
        });
        refreshConversations();
      } catch {
        /* persistence is best-effort */
      }
    })();
  }, [streaming, messages, refreshConversations]);

  const handleSelectConversation = useCallback((id: string) => {
    void getConversation(id)
      .then((conv) => {
        if (!conv) return;
        conversationIdRef.current = conv.id;
        createdAtRef.current = conv.createdAt || Date.now();
        setActiveConvId(conv.id);
        setStreaming(false);
        setMessages(
          conv.messages
            .filter((m) => m.role === 'user' || m.role === 'assistant')
            .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        );
      })
      .catch(() => {});
  }, []);

  const handleNewChat = useCallback(() => {
    conversationIdRef.current = null;
    setActiveConvId(null);
    setStreaming(false);
    setMessages(null);
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      void deleteConversation(id)
        .then(refreshConversations)
        .catch(() => {});
      if (id === activeConvId) handleNewChat();
    },
    [activeConvId, refreshConversations, handleNewChat],
  );

  const streamHandleRef = useRef<ReturnType<typeof connectNtpStream>>(null);

  // Stream events for this tab's conversation arrive on the 'sidecar' port —
  // every broadcast carries the conversationId/tabId the ask was bound to.
  useEffect(() => {
    const handle = connectNtpStream((msg) => {
      if (!msg || typeof msg !== 'object') return;
      const m = msg as {
        type?: string;
        tabId?: number;
        conversationId?: string;
        token?: string;
        content?: string;
        payload?: { message?: string; conversationId?: string };
      };
      const eventConvId = m.conversationId ?? m.payload?.conversationId;
      if (eventConvId && conversationIdRef.current && eventConvId !== conversationIdRef.current) {
        return;
      }
      if (!eventConvId && m.tabId != null && tabIdRef.current != null && m.tabId !== tabIdRef.current) {
        return;
      }

      if (m.type === MSG.ASSISTANT_TOKEN && typeof m.token === 'string') {
        const token = m.token;
        setMessages((prev) => {
          if (!prev) return prev;
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant' && last.streaming) {
            next[next.length - 1] = { ...last, content: last.content + token };
          } else {
            next.push({ role: 'assistant', content: token, streaming: true });
          }
          return next;
        });
      } else if (m.type === MSG.ASSISTANT_DONE) {
        setStreaming(false);
        setMessages((prev) => {
          if (!prev) return prev;
          const next = [...prev];
          const last = next[next.length - 1];
          const content =
            typeof m.content === 'string' && m.content ? m.content : (last?.content ?? '');
          if (last?.role === 'assistant') {
            next[next.length - 1] = { role: 'assistant', content };
          } else {
            next.push({ role: 'assistant', content });
          }
          return next;
        });
      } else if (m.type === MSG.ERROR || m.type === MSG.CHAT_ERROR) {
        setStreaming(false);
        setMessages((prev) =>
          prev
            ? [...prev, { role: 'assistant', content: m.payload?.message || 'Something went wrong.' }]
            : prev,
        );
      }
    });
    streamHandleRef.current = handle;
    return () => {
      streamHandleRef.current = null;
      handle?.disconnect();
    };
  }, []);

  const handleAsk = useCallback((text: string) => {
    const q = text.trim();
    if (!q) return;
    // Bare URLs / domains still navigate — everything else becomes a chat turn.
    const asUrl = toNavigableUrl(q);
    if (asUrl) {
      window.location.href = asUrl;
      return;
    }
    streamHandleRef.current?.ensureConnected();
    let convId = conversationIdRef.current;
    if (!convId) {
      convId = `ntp-${Date.now()}`;
      conversationIdRef.current = convId;
      setActiveConvId(convId);
    }
    setMessages((prev) => [...(prev ?? []), { role: 'user', content: q }]);
    setStreaming(true);
    void askAssistant(q, tabIdRef.current, convId).then((sent) => {
      if (!sent) {
        setStreaming(false);
        setMessages((prev) =>
          prev
            ? [...prev, { role: 'assistant', content: 'Could not reach the assistant.' }]
            : prev,
        );
      }
    });
  }, []);

  const handleExportPdf = useCallback(() => {
    if (!messages?.length) return;
    const clean = messages.filter((m) => m.content.trim());
    if (!clean.length) return;
    void exportConversationToPdf({
      locale: 'ar',
      turns: clean.map((m) => ({ role: m.role, content: m.content })),
    });
  }, [messages]);

  const chatMode = messages !== null;

  return (
    <>
      <BackgroundGradient />
      {chatMode && messages.length > 0 && (
        <button
          type="button"
          className="cc-ntp-theme-btn"
          data-testid="ntp-export-pdf"
          style={{ insetInlineEnd: '64px' }}
          onClick={handleExportPdf}
          aria-label="Export conversation as PDF"
          title="تصدير المحادثة PDF / Export PDF"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <path d="M12 18v-6" />
            <path d="m9 15 3 3 3-3" />
          </svg>
        </button>
      )}
      <button
        type="button"
        className="cc-ntp-theme-btn"
        onClick={handleToggleTheme}
        aria-label="Toggle theme"
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      >
        {theme === 'dark' ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>
      <div className="cc-ntp-shell">
        <HistorySidebar
          conversations={conversations}
          activeId={activeConvId}
          onSelect={handleSelectConversation}
          onNewChat={handleNewChat}
          onDelete={handleDeleteConversation}
        />
        <main className={`cc-ntp-container${chatMode ? ' cc-ntp-container--chat' : ''}`}>
          {!chatMode && <Greeting />}
          {chatMode && (
            <ChatThread
              messages={
                streaming && messages[messages.length - 1]?.role === 'user'
                  ? [...messages, { role: 'assistant', content: '…', streaming: true }]
                  : messages
              }
            />
          )}
          <SearchBox onSubmitQuery={handleAsk} />
          {!chatMode && <SuggestionChips onSelectQuery={handleAsk} />}
          {!chatMode && <SiteShortcuts />}
        </main>
      </div>
    </>
  );
};
