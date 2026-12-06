// Selection capture — debounced selectionchange / mouseup / keyup listener.
// Emits USER_SELECTION_CAPTURED via chrome.runtime.sendMessage.

import { MSG } from '../shared/ipc/types';

export interface SelectionPayload {
  text: string;
  html: string;
  url: string;
  timestamp: number;
  rect: { x: number; y: number; width: number; height: number };
  title: string;
}

export function getSelectionPayload(): SelectionPayload | null {
  try {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const container = document.createElement('div');
    container.appendChild(range.cloneContents());
    return {
      text: sel.toString().trim(),
      html: container.innerHTML,
      url: location.href,
      timestamp: Date.now(),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      title: document.title,
    };
  } catch {
    return null;
  }
}

export interface SelectionCaptureOptions {
  debounceMs?: number;
  onCapture?: (payload: SelectionPayload | null) => void;
}

export function installSelectionCapture(opts: SelectionCaptureOptions = {}): () => void {
  const debounceMs = opts.debounceMs ?? 150;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const emit = () => {
    const payload = getSelectionPayload();
    if (opts.onCapture) opts.onCapture(payload);
    if (payload) {
      try {
        chrome.runtime.sendMessage({
          type: MSG.USER_SELECTION_CAPTURED,
          payload: { selection: payload },
        });
      } catch {
        // chrome.runtime may be unavailable in some isolated contexts
      }
    }
  };

  const onEvent = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(emit, debounceMs);
  };

  document.addEventListener('selectionchange', onEvent, true);
  document.addEventListener('mouseup', onEvent, true);
  document.addEventListener('keyup', onEvent, true);

  return () => {
    if (timer) clearTimeout(timer);
    document.removeEventListener('selectionchange', onEvent, true);
    document.removeEventListener('mouseup', onEvent, true);
    document.removeEventListener('keyup', onEvent, true);
  };
}
