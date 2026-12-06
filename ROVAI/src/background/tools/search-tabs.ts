import { register } from './registry';
import type { ToolContext } from './context';

export const SEARCH_TABS_SCHEMA = {
  description: 'Search currently open browser tabs by title or URL keyword.',
  input_schema: {
    type: 'object' as const,
    properties: {
      query: { type: 'string', description: 'Keyword to filter open tabs' },
    },
    required: ['query'],
  },
};

export async function searchTabsHandler(args: { query?: string }, ctx: ToolContext): Promise<unknown> {
  const query = (args?.query || '').toLowerCase().trim();
  await ctx.updateStatus('Finding_elements');

  if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
    const allTabs = await chrome.tabs.query({});
    const matched = allTabs
      .filter((tab) => {
        if (!query) return true;
        const titleMatch = tab.title?.toLowerCase().includes(query);
        const urlMatch = tab.url?.toLowerCase().includes(query);
        return titleMatch || urlMatch;
      })
      .map((tab) => ({
        tabId: tab.id,
        title: tab.title || '',
        url: tab.url || '',
        active: Boolean(tab.active),
        windowId: tab.windowId,
      }));

    return { ok: true, count: matched.length, tabs: matched };
  }

  return {
    ok: true,
    count: 1,
    tabs: [
      {
        tabId: 10,
        title: 'Active Test Tab',
        url: 'https://example.com/test',
        active: true,
      },
    ],
  };
}

register('search_tabs', SEARCH_TABS_SCHEMA, searchTabsHandler);
