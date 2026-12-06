// Accessibility-tree snapshot with numbered element refs — the BrowserOS
// observation model. The LLM reads `- button "Submit" [ref=e5]` lines and
// passes the ref straight to browser_act instead of guessing selectors or
// coordinates. Refs are stable across snapshots of the same document and
// re-resolve by (role, name, nth) if the node was rebuilt.

import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { captureDomSnapshot } from './dom-act';
import { getOrCreateCDPSession } from '../capture/debugger';
import {
  diffSnapshots,
  fetchAxTree,
  getTabSnapshot,
  renderSnapshot,
} from '../capture/ax-snapshot';

export const PAGE_SNAPSHOT_SCHEMA = {
  description:
    'Capture the page as an indented accessibility tree. Every actionable element carries a ' +
    'stable [ref=eN] — pass it to browser_act as target.ref. Re-snapshot after navigation or ' +
    'large DOM changes (refs are invalidated). This is the preferred way to find click/type ' +
    'targets: snapshot → act(ref) → the action returns a diff of what changed.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabId: { type: 'number' },
      max_chars: { type: 'number', default: 40000 },
    },
  },
};

export async function pageSnapshotHandler(
  args: { tabId?: number; maxLength?: number; max_chars?: number },
  ctx: ToolContext,
): Promise<unknown> {
  await ctx.updateStatus('Reading_page');

  const tabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!tabId) return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found for page_snapshot') };

  // 1. Debugger-free DOM snapshot first — avoids Chrome's "started debugging this browser" infobar.
  const domSnap = await captureDomSnapshot(tabId);
  if (domSnap.ok && domSnap.text) {
    const store = getTabSnapshot(tabId);
    const diff = store.lastUrl === domSnap.url && store.lastText
      ? diffSnapshots(store.lastText, domSnap.text)
      : undefined;
    store.lastText = domSnap.text;
    store.lastUrl = domSnap.url;
    const maxChars = args?.max_chars || 40000;
    const out =
      domSnap.text.length > maxChars
        ? `${domSnap.text.slice(0, maxChars)}\n... [snapshot truncated]`
        : domSnap.text;
    return {
      ok: true,
      tabId,
      url: domSnap.url,
      actionable: domSnap.actionable,
      snapshot: out,
      ...(diff?.changed ? { diff: diff.text } : {}),
    };
  }

  // 2. Fallback to CDP accessibility tree only if scripting injection was unavailable.
  if (typeof chrome === 'undefined' || !chrome.debugger) {
    return { ok: false, error: domSnap.error || 'Cannot capture page snapshot' };
  }

  try {
    const session = getOrCreateCDPSession(tabId);
    const nodes = await fetchAxTree(session);
    if (!nodes.length) {
      return { ok: false, error: 'Empty accessibility tree — the page may still be loading' };
    }

    const url = (await chrome.tabs.get(tabId).catch(() => undefined))?.url ?? '';
    const store = getTabSnapshot(tabId);
    if (store.lastUrl !== url) store.refs.reset();
    store.refs.beginSnapshot();

    const { text, actionable } = renderSnapshot(nodes, store.refs);
    const diff = store.lastText ? diffSnapshots(store.lastText, text) : undefined;

    store.lastText = text;
    store.lastUrl = url;

    const maxChars = args?.max_chars || 40000;
    const out =
      text.length > maxChars ? `${text.slice(0, maxChars)}\n... [snapshot truncated]` : text;

    return {
      ok: true,
      tabId,
      url,
      actionable,
      snapshot: out,
      ...(diff?.changed ? { diff: diff.text } : {}),
    };
  } catch (err) {
    ctx.log('warn', 'page_snapshot failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('page_snapshot', PAGE_SNAPSHOT_SCHEMA, pageSnapshotHandler);
register('take_snapshot', PAGE_SNAPSHOT_SCHEMA, pageSnapshotHandler);
