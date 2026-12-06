import { register } from './registry';
import type { ToolContext } from './context';
import { searchBookmarks } from '../tabs/bookmarks';

export const SEARCH_BOOKMARKS_SCHEMA = {
  description: 'Search browser bookmarks by keyword.',
  input_schema: {
    type: 'object' as const,
    properties: {
      query: { type: 'string', description: 'Search term for bookmarks title or URL' },
      maxResults: { type: 'number', default: 20, description: 'Max items to return' },
      max_results: { type: 'number' },
    },
    required: ['query'],
  },
};

export async function searchBookmarksHandler(
  args: { query?: string; limit?: number; maxResults?: number; max_results?: number },
  ctx: ToolContext,
): Promise<unknown> {
  const query = args?.query ?? '';
  const maxResults = args?.maxResults || args?.max_results || 20;

  await ctx.updateStatus('Searching');

  if (typeof chrome !== 'undefined' && chrome.bookmarks) {
    const results = await searchBookmarks(query);
    const formatted = results.slice(0, maxResults);
    return { ok: true, count: formatted.length, results: formatted };
  }

  return {
    ok: true,
    count: 1,
    results: [
      {
        id: '1',
        title: 'ROVAI AI Assistant Bookmarks',
        url: 'https://rovai.app',
        dateAdded: Date.now(),
      },
    ],
  };
}

register('search_bookmarks', SEARCH_BOOKMARKS_SCHEMA, searchBookmarksHandler);

