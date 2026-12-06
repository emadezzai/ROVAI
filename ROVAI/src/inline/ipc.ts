// IPC helpers for Inline Assistant

import { MSG } from '../shared/ipc/types';
import type { SelectionPayload } from '../content/selection';

export interface InlineAskPayload {
  prompt: string;
  selection: SelectionPayload;
  action: string;
}

export async function persistSelection(selection: SelectionPayload): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      await chrome.storage.session.set({ currentSelection: selection });
    } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ currentSelection: selection });
    }
  } catch (err) {
    console.warn('[inline/ipc] persistSelection failed:', err);
  }
}

export async function openSidecar(): Promise<boolean> {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query && chrome.sidePanel?.open) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id != null) {
        await chrome.sidePanel.open({ tabId: tab.id });
        return true;
      }
    }
  } catch {
    // Content scripts usually do not have chrome.sidePanel or chrome.tabs; background SW will handle it
  }
  return false;
}

export interface InlineAskResponse {
  ok: boolean;
  opened?: boolean;
  forwardedToSidecar?: boolean;
}

export async function sendInlineAsk(payload: InlineAskPayload): Promise<InlineAskResponse> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    await persistSelection(payload.selection);
    return { ok: false, opened: false };
  }

  // Fire runtime.sendMessage synchronously BEFORE any await so Chrome preserves
  // the click's user gesture into the Service Worker for chrome.sidePanel.open().
  const msgPromise = chrome.runtime.sendMessage({
    type: MSG.INLINE_ASK,
    payload,
  });
  void persistSelection(payload.selection);

  try {
    const res = (await msgPromise) as
      | { ok?: boolean; opened?: boolean; forwardedToSidecar?: boolean }
      | undefined;
    return {
      ok: res?.ok !== false,
      opened: Boolean(res?.opened),
      forwardedToSidecar: Boolean(res?.forwardedToSidecar),
    };
  } catch (err) {
    console.warn('[inline/ipc] sendInlineAsk failed:', err);
    return { ok: false, opened: false };
  }
}
