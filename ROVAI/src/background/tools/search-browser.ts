import { register } from './registry';
import type { ToolContext } from './context';
import { searchHistoryHandler } from './search-history';
import { searchBookmarksHandler } from './search-bookmarks';
import { searchTabsHandler } from './search-tabs';

export const SEARCH_BROWSER_SCHEMA = {
  description: 'Search browser history, bookmarks, or tabs.',
  input_schema: {
    type: 'object' as const,
    properties: {
      query: { type: 'string', description: 'Keyword to search' },
      scope: {
        type: 'string',
        enum: ['history', 'bookmarks', 'tabs', 'recently_closed'],
        default: 'history',
        description: 'Scope to search within',
      },
      max_results: { type: 'number', default: 10 },
      since: { type: 'string' },
    },
    required: ['query'],
  },
};

export async function searchBrowserHandler(
  args: { query?: string; limit?: number; max_results?: number; since?: string | number | Date; scope?: string },
  ctx: ToolContext,
): Promise<unknown> {
  const scope: string = args?.scope || 'history';
  const query: string = args?.query || '';

  if (scope === 'history') {
    return searchHistoryHandler({ query, maxResults: args.max_results, since: args.since }, ctx);
  }

  if (scope === 'bookmarks') {
    return searchBookmarksHandler({ query, maxResults: args.max_results }, ctx);
  }

  if (scope === 'tabs') {
    return searchTabsHandler({ query }, ctx);
  }

  if (scope === 'recently_closed') {
    if (typeof chrome !== 'undefined' && chrome.sessions?.getRecentlyClosed) {
      const closed = await chrome.sessions.getRecentlyClosed({ maxResults: args.max_results || 10 });
      return { ok: true, scope, sessions: closed };
    }
    return { ok: true, simulated: true, scope, sessions: [] };
  }

  return { ok: false, error: `Unsupported search scope: ${scope}` };
}

register('search_browser', SEARCH_BROWSER_SCHEMA, searchBrowserHandler);
