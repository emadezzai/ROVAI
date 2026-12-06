import { register } from './registry';
import type { ToolContext } from './context';
import { getSettings } from '../../shared/storage/settings';
import { tabManager } from '../tabs/manager';
import { isValidUrl } from '../tabs/url-validator';
import { checkUrlAllowed } from '../policy';
import { taskTabTracker } from '../agent/task-tabs';

export const OPEN_PAGE_SCHEMA = {
  description: 'Open a URL in a new or existing browser tab.',
  input_schema: {
    type: 'object' as const,
    properties: {
      url: { type: 'string', description: 'URL to open' },
      active: { type: 'boolean', default: true, description: 'Whether the tab should be active' },
    },
    required: ['url'],
  },
};

export async function openPageHandler(
  args: { url?: string; active?: boolean; newTab?: boolean },
  ctx: ToolContext,
): Promise<unknown> {
  const url = args?.url;
  if (!url) {
    throw new Error('URL is required for open_page');
  }

  if (!isValidUrl(url)) {
    return { ok: false, error: `Invalid or disallowed URL protocol: ${url}` };
  }

  const denied = await checkUrlAllowed(url);
  if (denied) return { ok: false, error: denied };

  await ctx.updateStatus('Searching');
  // NTP background mode: agent-opened pages must never steal focus from the
  // chat tab — force every open into an inactive background tab.
  const makeActive = ctx.backgroundFromNtp ? false : args.active !== false;

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    // Stay in the current active web tab by default when invoked from Sidecar on a normal page,
    // unless the caller explicitly requested a new tab (newTab: true) or we are in NTP background mode.
    if (!ctx.backgroundFromNtp && args.newTab !== true) {
      const targetTabId = ctx.activeTabId ?? ctx.sender?.tab?.id;
      if (targetTabId && targetTabId !== ctx.protectedTabId) {
        const currentTab = await chrome.tabs.get(targetTabId).catch(() => undefined);
        const currentUrl = currentTab?.url || '';
        const isProtectedSystemTab =
          currentUrl.startsWith('chrome://') ||
          currentUrl.startsWith('chrome-extension://') ||
          currentUrl.startsWith('devtools://');
        if (currentTab?.id && !isProtectedSystemTab) {
          await tabManager.navigateTab(currentTab.id, url);
          return { ok: true, tabId: currentTab.id, url, existing: true, sameTab: true, active: true };
        }
      }
    }

    // Check if tab with matching URL already exists
    const existingTabs = await tabManager.queryTabs({});
    const normalizedTarget = url.replace(/\/$/, '');
    const found = existingTabs.find((t) => t.url && t.url.replace(/\/$/, '') === normalizedTarget);

    if (found?.id) {
      if (found.id === ctx.protectedTabId) {
        // The "existing" match is the NTP chat tab itself — a same-URL match
        // can never excuse navigating it; open a fresh background tab.
      } else {
        if (makeActive) {
          await chrome.tabs.update(found.id, { active: true });
        }
        if (ctx.taskId && found.id) {
          taskTabTracker.trackTab(ctx.taskId, found.id);
        }
        return { ok: true, tabId: found.id, url, existing: true, active: makeActive };
      }
    }

    const prefs = await getSettings().catch(() => null);
    if (prefs && !prefs.agentAllowTabCreation) {
      return { ok: false, error: 'Tab creation is disabled in Settings → Agent' };
    }

    const tab = await tabManager.openTab(url, { active: makeActive });
    if (ctx.taskId && tab?.id) {
      taskTabTracker.trackTab(ctx.taskId, tab.id);
    }
    return { ok: true, tabId: tab.id, url, existing: false, active: makeActive };
  }

  return { ok: true, simulated: true, tabId: 101, url, active: makeActive };
}

register('open_page', OPEN_PAGE_SCHEMA, openPageHandler);
