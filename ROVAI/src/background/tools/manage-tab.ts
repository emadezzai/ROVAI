import { register } from './registry';
import { NO_BACKGROUND_TAB_ERROR, PROTECTED_NTP_TAB_ERROR, type ToolContext } from './context';
import { tabManager } from '../tabs/manager';

export const MANAGE_TAB_SCHEMA = {
  description:
    'Control browser tabs: list all open tabs, focus a tab, navigate its history ' +
    '(back / forward / reload), pin / unpin, duplicate, or mute / unmute. ' +
    'Use `list` to discover tab IDs before acting.',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        enum: [
          'list',
          'switch',
          'back',
          'forward',
          'reload',
          'pin',
          'unpin',
          'duplicate',
          'mute',
          'unmute',
        ],
        description: 'Operation to perform.',
      },
      tabId: {
        type: 'number',
        description: 'Target tab ID. Required for every action except "list". Defaults to the active tab.',
      },
      bypassCache: {
        type: 'boolean',
        description: 'For action "reload" — hard reload ignoring the cache.',
      },
    },
    required: ['action'],
  },
};

interface ManageTabArgs {
  action?: string;
  tabId?: number;
  bypassCache?: boolean;
}

export async function manageTabHandler(args: ManageTabArgs, ctx: ToolContext): Promise<unknown> {
  const action = args?.action;
  if (!action) return { ok: false, error: 'action is required' };

  if (action === 'list') {
    const tabs = await tabManager.queryTabs({});
    return {
      ok: true,
      count: tabs.length,
      tabs: tabs.map((t) => ({
        tabId: t.id,
        title: t.title || '',
        url: t.url || '',
        active: Boolean(t.active),
        pinned: Boolean(t.pinned),
        groupId: t.groupId,
        windowId: t.windowId,
        muted: Boolean(t.mutedInfo?.muted),
      })),
    };
  }

  // NTP background mode: `switch` only steals focus from the chat tab — it has
  // no meaning against background work tabs, so refuse it outright.
  if (ctx.backgroundFromNtp && action === 'switch') {
    return { ok: false, error: 'switch steals focus — not allowed from the NTP chat' };
  }

  const resolved = await ctx.resolveTabId({ tabId: args?.tabId });
  let tabId = resolved;
  if (resolved == null && typeof args?.tabId === 'number' && args.tabId === ctx.protectedTabId) {
    return { ok: false, error: PROTECTED_NTP_TAB_ERROR };
  }
  if (tabId == null && ctx.backgroundFromNtp) {
    return { ok: false, error: NO_BACKGROUND_TAB_ERROR };
  }
  if (!tabId) {
    const active = await tabManager.getActiveTab();
    tabId = active?.id;
  }
  if (!tabId) return { ok: false, error: 'No target tabId and no active tab available' };

  try {
    switch (action) {
      case 'switch': {
        const tab = await tabManager.switchToTab(tabId);
        return { ok: true, action, tabId, url: tab?.url };
      }
      case 'back':
        await tabManager.goBack(tabId);
        return { ok: true, action, tabId };
      case 'forward':
        await tabManager.goForward(tabId);
        return { ok: true, action, tabId };
      case 'reload':
        await tabManager.reloadTab(tabId, args?.bypassCache === true);
        return { ok: true, action, tabId };
      case 'pin':
        await tabManager.setPinned(tabId, true);
        return { ok: true, action, tabId };
      case 'unpin':
        await tabManager.setPinned(tabId, false);
        return { ok: true, action, tabId };
      case 'duplicate': {
        const dup = await tabManager.duplicateTab(tabId);
        return { ok: true, action, tabId, newTabId: dup?.id };
      }
      case 'mute':
        await tabManager.muteTab(tabId, true);
        return { ok: true, action, tabId };
      case 'unmute':
        await tabManager.muteTab(tabId, false);
        return { ok: true, action, tabId };
      default:
        return { ok: false, error: `Unsupported action: ${action}` };
    }
  } catch (err) {
    ctx.log('warn', `manage_tab ${action} failed`, err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('manage_tab', MANAGE_TAB_SCHEMA, manageTabHandler);
