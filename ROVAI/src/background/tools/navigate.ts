import { register } from './registry';
import { PROTECTED_NTP_TAB_ERROR, type ToolContext } from './context';
import { tabManager } from '../tabs/manager';
import { isValidUrl } from '../tabs/url-validator';
import { checkUrlAllowed } from '../policy';
import { taskTabTracker } from '../agent/task-tabs';

export const NAVIGATE_SCHEMA = {
  description: 'Navigate a browser tab to a specified URL.',
  input_schema: {
    type: 'object' as const,
    properties: {
      url: { type: 'string', description: 'Destination URL to navigate to' },
      tabId: { type: 'number', description: 'Target tab ID to navigate' },
      newTab: { type: 'boolean', default: false, description: 'Whether to open in a new tab' },
    },
    required: ['url'],
  },
};

export async function navigateHandler(
  args: { url?: string; action?: string; tabId?: number; newTab?: boolean },
  ctx: ToolContext,
): Promise<unknown> {
  const url = args?.url;
  if (!url) {
    throw new Error('URL is required for navigate');
  }

  if (!isValidUrl(url)) {
    return { ok: false, error: `Invalid or disallowed URL protocol: ${url}` };
  }

  const denied = await checkUrlAllowed(url);
  if (denied) return { ok: false, error: denied };

  await ctx.updateStatus('Searching');

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    // NTP background mode: never navigate the chat tab — explicit asks for it
    // get a corrective error, everything else opens a background tab.
    if (ctx.backgroundFromNtp && args.tabId === ctx.protectedTabId) {
      return { ok: false, error: PROTECTED_NTP_TAB_ERROR };
    }
    if (ctx.backgroundFromNtp && (args.newTab || args.tabId == null)) {
      const tab = await tabManager.openTab(url, { active: false });
      if (ctx.taskId && tab?.id) {
        taskTabTracker.trackTab(ctx.taskId, tab.id);
      }
      return { ok: true, tabId: tab.id, url, newTab: true, background: true };
    }

    if (args.newTab) {
      const tab = await tabManager.openTab(url, { active: true });
      if (ctx.taskId && tab?.id) {
        taskTabTracker.trackTab(ctx.taskId, tab.id);
      }
      return { ok: true, tabId: tab.id, url, newTab: true };
    }

    let targetTabId = args.tabId || ctx.activeTabId || ctx.sender?.tab?.id;
    if (!targetTabId) {
      const activeTab = await tabManager.getActiveTab();
      targetTabId = activeTab?.id;
    }

    if (targetTabId) {
      await tabManager.navigateTab(targetTabId, url);
      return { ok: true, tabId: targetTabId, url };
    }

    const created = await tabManager.openTab(url, { active: true });
    if (ctx.taskId && created?.id) {
      taskTabTracker.trackTab(ctx.taskId, created.id);
    }
    return { ok: true, tabId: created.id, url, newTab: true };
  }

  return { ok: true, simulated: true, url, tabId: args?.tabId || 1 };
}


register('browser_navigate', NAVIGATE_SCHEMA, navigateHandler);
register('navigate', NAVIGATE_SCHEMA, navigateHandler);
