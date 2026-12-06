import { z } from 'zod';
import { createScopedLogger } from '../../../shared/logger';
import { MSG } from '../../../shared/ipc/types';
import * as streams from '../../chat/streams';
import * as chatHistory from '../../chat/history';
import { broadcast } from '../../state';
import { consumeInterrupted } from '../../recovery';
import { openSidePanelForTab, openSidecarFallbackWindow } from '../../sidepanel';
import { type GenericMessage } from '../../../shared/llm/messages';
import { setTranscript, forgetTranscript } from '../../transcript-store';

const log = createScopedLogger('handlers/chat/session');

export async function handleOpenSidecar(
  payload: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  const p = payload as { tabId?: number } | undefined;
  let tabId = p?.tabId ?? sender?.tab?.id;
  if (tabId == null && chrome.tabs?.query) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab?.id;
  }
  let opened = await openSidePanelForTab(tabId);
  if (!opened) {
    opened = await openSidecarFallbackWindow(tabId);
  }
  return { ok: true, opened };
}

export function handleUserCancel(payload: unknown): unknown {
  const parsed = z.object({ conversationId: z.string().min(1) }).safeParse(payload);
  if (!parsed.success) {
    return { ok: false, code: 'invalid-payload', message: 'conversationId is required' };
  }
  log.debug('USER_CANCEL received, aborting stream', parsed.data.conversationId);
  const cancelled = streams.cancel(parsed.data.conversationId);
  return {
    ok: true,
    type: MSG.USER_CANCEL,
    status: cancelled ? 'cancelled' : 'idle',
    conversationId: parsed.data.conversationId,
  };
}

export async function handleNtpQuery(
  payload: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  const p = payload as { query?: string } | undefined;
  const query = p?.query || '';
  const askTs = Date.now();
  const opened = openSidePanelForTab(sender?.tab?.id);
  try { void chrome.storage.session.set({ pendingNtpQuery: { question: query, ts: askTs } }); } catch {}
  if (!(await opened)) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id != null && tab.id !== sender?.tab?.id) await openSidePanelForTab(tab.id);
    } catch (err) {
      log.warn('Failed to open sidePanel for NTP_QUERY:', err);
    }
  }
  if (query) {
    broadcast('sidecar', { type: MSG.USER_ASK, payload: { question: query, ts: askTs, source: 'ntp' } });
  }
  return { ok: true, query };
}

export async function handleOpenConversation(payload: unknown): Promise<unknown> {
  const p = (payload ?? {}) as { conversationId?: string };
  const conversationId = String(p.conversationId ?? '');
  if (!conversationId) return { ok: false, error: 'missing conversationId' };
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id != null) await openSidePanelForTab(tab.id);
  } catch (err) {
    log.warn('OPEN_CONVERSATION openSidePanel failed:', err);
  }
  broadcast('sidecar', { type: 'OPEN_CONVERSATION', payload: { conversationId } });
  return { ok: true, conversationId };
}

export function handleInflightStatus(payload: unknown): unknown {
  const p = (payload ?? {}) as { conversationId?: string };
  const convId = typeof p.conversationId === 'string' ? p.conversationId : '';
  return { ok: true, interrupted: convId ? consumeInterrupted(convId) : false };
}

export function handleNewChat(payload: unknown): unknown {
  const p = (payload ?? {}) as { tabId?: number; conversationId?: string };
  if (typeof p.conversationId === 'string') chatHistory.forget(p.conversationId);
  if (typeof p.tabId === 'number') forgetTranscript(p.tabId);
  return { ok: true, type: 'NEW_CHAT', tabId: p.tabId };
}

export function handleSeedHistory(payload: unknown): unknown {
  const p = (payload ?? {}) as {
    tabId?: number;
    conversationId?: string;
    messages?: Array<{ role?: string; content?: string }>;
  };
  if (Array.isArray(p.messages)) {
    const mapped: GenericMessage[] = p.messages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))
      .slice(-20);
    if (typeof p.conversationId === 'string') {
      chatHistory.forget(p.conversationId);
      chatHistory.append(p.conversationId, mapped);
    }
    if (typeof p.tabId === 'number') {
      setTranscript(p.tabId, mapped.map((m) => ({ role: m.role, content: String(m.content ?? '') })));
    }
  }
  return { ok: true, type: MSG.SEED_HISTORY, tabId: p.tabId };
}
