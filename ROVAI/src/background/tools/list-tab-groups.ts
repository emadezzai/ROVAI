import { register } from './registry';
import type { ToolContext } from './context';
import { tabGroupManager } from '../tabs/groups';

export const LIST_TAB_GROUPS_SCHEMA = {
  description: 'List all browser tab groups with their title, color, and member tabs.',
  input_schema: {
    type: 'object' as const,
    properties: {},
  },
};

export async function listTabGroupsHandler(_args: unknown, ctx: ToolContext): Promise<unknown> {
  if (typeof chrome === 'undefined' || !chrome.tabGroups?.query) {
    return { ok: true, simulated: true, count: 0, groups: [] };
  }
  try {
    const groups = await tabGroupManager.listGroups();
    return {
      ok: true,
      count: groups.length,
      groups: groups.map((g) => ({
        id: g.id,
        title: g.title,
        color: g.color,
        windowId: g.windowId,
        tabIds: g.tabs.map((t) => t.id),
      })),
    };
  } catch (err) {
    ctx.log('warn', 'list_tab_groups failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('list_tab_groups', LIST_TAB_GROUPS_SCHEMA, listTabGroupsHandler);
