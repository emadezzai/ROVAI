// Where this copy of the sidecar is running.
//
// The same page serves the side panel and the full-tab reading view; the tab
// view is opened with ?fullscreen=1 (and the conversation id, so the thread
// comes along instead of starting empty).

export type Surface = 'panel' | 'tab';

export interface SurfaceInfo {
  surface: Surface;
  /** Conversation to restore, when opened from the panel. */
  conversationId?: string;
}

export function readSurface(search: string = typeof location !== 'undefined' ? location.search : ''): SurfaceInfo {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return { surface: 'panel' };
  }
  const full = params.get('fullscreen');
  return {
    surface: full === '1' || full === 'true' ? 'tab' : 'panel',
    conversationId: params.get('conv') || undefined,
  };
}

export function fullscreenUrl(conversationId?: string | null): string {
  const query = new URLSearchParams({ fullscreen: '1' });
  if (conversationId) query.set('conv', conversationId);
  const path = `src/sidecar/index.html?${query.toString()}`;
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(path);
  }
  return path;
}
