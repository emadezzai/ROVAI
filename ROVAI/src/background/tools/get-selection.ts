import { register } from './registry';
import type { ToolContext } from './context';

export const GET_SELECTION_SCHEMA = {
  description:
    'Return the text the user has currently selected (highlighted) on the active page, ' +
    'with its HTML, the page URL and title. Empty when nothing is selected.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabId: { type: 'number', description: 'Target tab. Defaults to the active tab.' },
    },
  },
};

// Serialized in the page context by chrome.scripting — mirrors
// getSelectionPayload() in src/content/selection.ts.
function readSelectionInPage() {
  try {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return { text: '', html: '', url: location.href, title: document.title };
    }
    const range = sel.getRangeAt(0);
    const container = document.createElement('div');
    container.appendChild(range.cloneContents());
    return {
      text: sel.toString().trim(),
      html: container.innerHTML,
      url: location.href,
      title: document.title,
    };
  } catch {
    return { text: '', html: '', url: location.href, title: document.title };
  }
}

export async function getSelectionHandler(args: { tabId?: number }, ctx: ToolContext): Promise<unknown> {
  let tabId: number | undefined = args?.tabId || ctx.activeTabId || ctx.sender?.tab?.id;
  if (!tabId && typeof chrome !== 'undefined' && chrome.tabs?.query) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab?.id;
  }
  if (!tabId) return { ok: false, error: 'No active tab found' };

  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return { ok: true, simulated: true, text: '', html: '' };
  }

  // Google Docs paints on canvas — window.getSelection() is empty there. Route
  // through the main-world Docs shim instead.
  try {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab?.url && /^https?:\/\/docs\.google\.com\/document\//.test(tab.url)) {
      const res = await chrome.tabs
        .sendMessage(tabId, { type: 'GDOCS_OP', payload: { op: 'getSelection' } })
        .catch(() => null);
      if (res?.ok) {
        const text = String(res.result ?? '');
        return { ok: true, tabId, text, html: '', url: tab.url, title: tab.title ?? '', hasSelection: Boolean(text), via: 'gdocs' };
      }
      // Fall through to the normal path if the shim isn't up yet.
    }
  } catch {
    /* non-fatal */
  }

  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: readSelectionInPage,
    });
    const payload = (res?.result as Record<string, unknown>) || { text: '', html: '' };
    return { ok: true, tabId, ...payload, hasSelection: Boolean(payload.text) };
  } catch (err) {
    ctx.log('warn', 'get_selection failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('get_selection', GET_SELECTION_SCHEMA, getSelectionHandler);
