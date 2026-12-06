export interface ClosedTabInfo {
  sessionId?: string;
  url?: string;
  title?: string;
  windowId?: number;
}

export interface ClosedWindowInfo {
  sessionId?: string;
  tabs?: chrome.tabs.Tab[];
}

export interface ClosedSessionItem {
  lastModified: number;
  tab: ClosedTabInfo | null;
  window: ClosedWindowInfo | null;
}

export async function getRecentlyClosed(maxResults = 10): Promise<ClosedSessionItem[]> {
  if (typeof chrome === 'undefined' || !chrome.sessions?.getRecentlyClosed) {
    return [];
  }
  const sessions = await chrome.sessions.getRecentlyClosed({ maxResults });
  return sessions.map((s) => ({
    lastModified: s.lastModified,
    tab: s.tab
      ? {
          sessionId: s.tab.sessionId,
          url: s.tab.url,
          title: s.tab.title,
          windowId: s.tab.windowId,
        }
      : null,
    window: s.window
      ? {
          sessionId: s.window.sessionId,
          tabs: s.window.tabs,
        }
      : null,
  }));
}

export async function restoreSession(sessionId: string): Promise<chrome.sessions.Session | undefined> {
  if (typeof chrome === 'undefined' || !chrome.sessions?.restore) {
    return undefined;
  }
  return await chrome.sessions.restore(sessionId);
}
