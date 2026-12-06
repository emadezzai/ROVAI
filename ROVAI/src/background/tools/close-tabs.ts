import { register } from './registry';
import { PROTECTED_NTP_TAB_ERROR, type ToolContext } from './context';
import { requestPermission } from './permissions';
import { tabManager } from '../tabs/manager';
import { taskTabTracker } from '../agent/task-tabs';

export const CLOSE_TABS_SCHEMA = {
  description: 'Close browser tabs by ID.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabIds: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of tab IDs to close',
      },
      tab_ids: {
        type: 'array',
        items: { type: 'number' },
        description: 'Alternative alias for tab IDs to close',
      },
      askConfirmation: {
        type: 'boolean',
        default: true,
        description: 'Whether to prompt for confirmation before closing tabs',
      },
    },
  },
};

export async function closeTabsHandler(
  args: { tabIds?: number[]; tab_ids?: number[]; askConfirmation?: boolean },
  ctx: ToolContext,
): Promise<unknown> {
  const ids: number[] = args?.tabIds || args?.tab_ids || [];
  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, error: 'No tabIds provided to close' };
  }

  // NTP background mode: closing the chat tab would kill the conversation —
  // refuse it instead of silently dropping the user's screen.
  if (ctx.protectedTabId != null && ids.includes(ctx.protectedTabId)) {
    return { ok: false, error: PROTECTED_NTP_TAB_ERROR };
  }

  if (args.askConfirmation) {
    const perm = await requestPermission(
      {
        type: 'closeTabs',
        details: { tabIds: ids },
      },
      ctx,
    );
    if (!perm.granted) {
      return { ok: false, error: 'Permission denied by user to close tabs' };
    }
  }

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    await tabManager.closeTabs(ids);
    if (ctx.taskId) {
      ids.forEach((id) => taskTabTracker.untrackTab(ctx.taskId!, id));
    }
    return { ok: true, closed: ids, count: ids.length };
  }

  return { ok: true, simulated: true, closed: ids, count: ids.length };
}

register('close_tabs', CLOSE_TABS_SCHEMA, closeTabsHandler);
register('close_browser_tabs', CLOSE_TABS_SCHEMA, closeTabsHandler);

