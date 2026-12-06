// Stub handler skeleton. Every handler module exports `handle(msg, sender)`.
//
// Real implementations come in later phases (3 content scripts, 4 DOM actions,
// 6 LLM streaming, 10 agent loop, etc.). For now every handler:
//   - logs the message
//   - returns { ok: true, echoedType: msg.type, payload: msg.payload }

import { createScopedLogger } from '../../shared/logger';
import type { ScopedLogger } from '../../shared/logger';
import { captureRegion } from '../capture/screenshot';
import { broadcast } from '../state';

const log: ScopedLogger = createScopedLogger('handlers/page-action');

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`pageAction ${msg.type}`, msg.payload);
  const p = (msg.payload ?? {}) as Record<string, unknown>;

  if (typeof chrome === 'undefined' || !chrome.tabs) {
    return { ok: true, echoedType: msg.type, payload: msg.payload };
  }

  // Composer "capture region" button → arm the picker's overlay in the tab.
  if (msg.type === 'CAPTURE_PARTIAL_SCREENSHOT') {
    const tabId = (p.tabId as number) ?? (await activeTabId());
    if (tabId == null) return { ok: false, error: 'no active tab' };
    await chrome.tabs
      .sendMessage(tabId, { type: 'CAPTURE_PARTIAL_SCREENSHOT' })
      .catch(() => {});
    return { ok: true, armed: true, tabId };
  }

  // Picker finished — crop the region and hand it to the sidecar composer.
  if (msg.type === 'SCREENSHOT_REGION') {
    const rect = p.rect as { x: number; y: number; width: number; height: number } | undefined;
    const tabId = sender.tab?.id ?? (await activeTabId());
    if (!rect || tabId == null) return { ok: false, error: 'missing rect/tab' };
    try {
      const dataUrl = await captureRegion(tabId, rect, { format: 'jpeg', quality: 80 });
      broadcast('sidecar', { type: 'SCREENSHOT_ATTACHED', payload: { dataUrl } });
      return { ok: true, dataUrl };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { ok: true, echoedType: msg.type, payload: msg.payload };
}
