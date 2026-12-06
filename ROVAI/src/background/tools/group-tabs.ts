import { register } from './registry';
import type { ToolContext } from './context';
import { getSettings } from '../../shared/storage/settings';
import { tabGroupManager, type TabGroupColor } from '../tabs/groups';

export const GROUP_TABS_SCHEMA = {
  description: 'Group multiple browser tabs under a tab group with title and color.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabIds: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of tab IDs to group together',
      },
      tab_ids: {
        type: 'array',
        items: { type: 'number' },
      },
      title: { type: 'string', description: 'Title label for the tab group' },
      group_title: { type: 'string' },
      color: {
        type: 'string',
        enum: ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan'],
        description: 'Color theme for the tab group',
      },
      group_color: { type: 'string' },
    },
  },
};

export async function groupTabsHandler(
  args: { tabIds?: number[]; tab_ids?: number[]; title?: string; group_title?: string; color?: `${chrome.tabGroups.Color}`; group_color?: `${chrome.tabGroups.Color}` },
  ctx: ToolContext,
): Promise<unknown> {
  const ids: number[] = args?.tabIds || args?.tab_ids || [];
  if (!Array.isArray(ids) || ids.length === 0) {
    return { ok: false, error: 'No tabIds provided to group' };
  }

  const prefs = await getSettings().catch(() => null);
  if (prefs && !prefs.agentAllowTabGrouping) {
    return { ok: false, error: 'Tab grouping is disabled in Settings → Agent' };
  }

  const title = args?.title || args?.group_title || 'ROVAI Group';
  const color = (args?.color || args?.group_color || 'blue') as TabGroupColor;

  ctx.log('info', `Grouping tabs ${ids.join(',')} as "${title}" (${color})`);

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    try {
      const groupId = await tabGroupManager.createGroup(ids, { title, color });
      return { ok: true, groupId, tabIds: ids, title, color };
    } catch (err) {
      ctx.log('warn', 'Failed to group tabs with tabGroupManager', err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { ok: true, simulated: true, groupId: 1, tabIds: ids, title, color };
}

register('group_tabs', GROUP_TABS_SCHEMA, groupTabsHandler);
register('group_open_browser_tabs', GROUP_TABS_SCHEMA, groupTabsHandler);

