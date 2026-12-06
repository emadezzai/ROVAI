import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('handlers/tab');

export interface Suggestion {
  title: string;
  url: string;
  source: 'tab' | 'history' | 'bookmark';
}

// Local autosuggest — sourced from the user's own open tabs, history, and bookmarks.
export async function autosuggest(query: string, limit = 8): Promise<Suggestion[]> {
  const q = query.trim();
  if (!q || typeof chrome === 'undefined') return [];

  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const push = (title: string | undefined, url: string | undefined, source: Suggestion['source']) => {
    if (!url || seen.has(url) || out.length >= limit) return;
    seen.add(url);
    out.push({ title: title || url, url, source });
  };

  // Open tabs first — most likely what the user means.
  if (chrome.tabs?.query) {
    try {
      const tabs = await chrome.tabs.query({});
      const ql = q.toLowerCase();
      for (const t of tabs) {
        if (
          (t.title && t.title.toLowerCase().includes(ql)) ||
          (t.url && t.url.toLowerCase().includes(ql))
        ) {
          push(t.title, t.url, 'tab');
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (chrome.history?.search) {
    try {
      const items = await chrome.history.search({ text: q, maxResults: limit, startTime: 0 });
      for (const it of items) push(it.title, it.url, 'history');
    } catch {
      /* ignore */
    }
  }

  if (chrome.bookmarks?.search) {
    try {
      const nodes = await chrome.bookmarks.search(q);
      for (const n of nodes.slice(0, limit)) push(n.title, n.url, 'bookmark');
    } catch {
      /* ignore */
    }
  }

  return out.slice(0, limit);
}

export async function handle(
  msg: { type: string; payload?: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`tab ${msg.type}`, msg.payload);
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};

  if (msg.type === 'AUTOSUGGEST') {
    const suggestions = await autosuggest(String(payload.query ?? ''));
    return { ok: true, suggestions };
  }

  return { ok: true, echoedType: msg.type, payload: msg.payload };
}
