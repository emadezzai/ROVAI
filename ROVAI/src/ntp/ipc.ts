// NTP IPC helper — connects the New Tab Page with Chrome APIs & SW

import { MSG } from '../shared/ipc/types';

export async function sendNtpQuery(query: string): Promise<void> {
  const trimmed = query.trim();
  if (!trimmed) return;

  // Bare URLs / domains navigate directly instead of asking the AI.
  const asUrl = toNavigableUrl(trimmed);
  if (asUrl) {
    window.location.href = asUrl;
    return;
  }

  // Notify background service worker to open sidecar with the query — the AI
  // answers there directly; no search-engine redirect.
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage({
        type: 'NTP_QUERY',
        payload: { query: trimmed },
      });
    }
  } catch (err) {
    console.warn('[ntp] failed to send query to background:', err);
  }
}

export function toNavigableUrl(text: string): string | null {
  if (/\s/.test(text)) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(text)) return `https://${text}`;
  return null;
}

/** This NTP tab's id, so we can bind an ask and filter its stream events. */
export function getOwnTabId(): Promise<number | undefined> {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.getCurrent) {
      return chrome.tabs
        .getCurrent()
        .then((t) => t?.id)
        .catch(() => undefined);
    }
  } catch {
    /* ignore */
  }
  return Promise.resolve(undefined);
}

export interface NtpStreamHandle {
  ensureConnected: () => void;
  disconnect: () => void;
}

/**
 * Resilient long-lived port registered under the 'sidecar' name — that is the
 * channel the SW broadcasts ASSISTANT_TOKEN / ASSISTANT_DONE / ERROR stream
 * events on. Auto-reconnects after MV3 service worker idle recycles so NTP
 * never hangs waiting for a reply.
 */
export function connectNtpStream(onEvent: (msg: unknown) => void): NtpStreamHandle | null {
  try {
    if (typeof chrome === 'undefined' || !chrome.runtime?.connect) return null;
    let port: chrome.runtime.Port | null = null;
    let disposed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const open = () => {
      if (disposed || port) return;
      try {
        const next = chrome.runtime.connect({ name: 'ntp' });
        port = next;
        attempt = 0;
        next.onMessage.addListener(onEvent);
        next.onDisconnect.addListener(() => {
          if (port === next) port = null;
          if (disposed) return;
          const delay = Math.min(250 * Math.pow(2, attempt), 2000);
          attempt += 1;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            timer = null;
            open();
          }, delay);
        });
      } catch {
        port = null;
      }
    };

    open();

    return {
      ensureConnected: () => open(),
      disconnect: () => {
        disposed = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        try {
          port?.disconnect();
        } catch {
          /* already closed */
        }
        port = null;
      },
    };
  } catch {
    return null;
  }
}

/** Send a question into the agent loop — the answer streams back on the port. */
export async function askAssistant(
  question: string,
  tabId?: number,
  conversationId?: string,
): Promise<boolean> {
  const q = question.trim();
  if (!q) return false;
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage({
        type: MSG.USER_ASK,
        payload: { conversationId, question: q, tabId },
      });
      return true;
    }
  } catch (err) {
    console.warn('[ntp] failed to send question to background:', err);
  }
  return false;
}

export async function openSidecarWithPrompt(prompt: string): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage({
        type: 'NTP_QUERY',
        payload: { query: prompt },
      });
    }
  } catch (err) {
    console.warn('[ntp] failed to open sidecar with prompt:', err);
  }
}

export async function getThemePreference(): Promise<'light' | 'dark'> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
      const res = await chrome.storage.sync.get('theme');
      if (res.theme === 'dark' || res.theme === 'light') {
        return res.theme;
      }
    }
  } catch {
    // ignore
  }

  try {
    const saved = localStorage.getItem('rovai_theme');
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // ignore
  }

  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export async function setThemePreference(theme: 'light' | 'dark'): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.sync) {
      await chrome.storage.sync.set({ theme });
    }
  } catch {
    // ignore
  }

  try {
    localStorage.setItem('rovai_theme', theme);
  } catch {
    // ignore
  }
}
