import { register } from './registry';
import type { ToolContext } from './context';
import { tabGroupManager } from '../tabs/groups';

export const UNGROUP_TABS_SCHEMA = {
  description: 'Remove browser tabs from their tab group.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabIds: { type: 'array', items: { type: 'number' }, description: 'Tab IDs to ungroup' },
      tab_ids: { type: 'array', items: { type: 'number' } },
    },
  },
};

export async function ungroupTabsHandler(
  args: { tabIds?: number[]; tab_ids?: number[] },
  ctx: ToolContext,
): Promise<unknown> {
  const ids: number[] = args?.tabIds || args?.tab_ids || [];
  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, error: 'No tabIds provided to ungroup' };
  }

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    try {
      await tabGroupManager.removeFromGroup(ids);
      return { ok: true, ungrouped: ids, count: ids.length };
    } catch (err) {
      ctx.log('warn', 'ungroup_tabs failed', err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { ok: true, simulated: true, ungrouped: ids, count: ids.length };
}

register('ungroup_tabs', UNGROUP_TABS_SCHEMA, ungroupTabsHandler);
register('ungroup_open_browser_tabs', UNGROUP_TABS_SCHEMA, ungroupTabsHandler);
