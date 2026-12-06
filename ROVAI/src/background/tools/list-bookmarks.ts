import { register } from './registry';
import type { ToolContext } from './context';
import { listAllBookmarks } from '../tabs/bookmarks';

export const LIST_BOOKMARKS_SCHEMA = {
  description: 'List the user\'s bookmarks (flattened across all folders).',
  input_schema: {
    type: 'object' as const,
    properties: {
      maxResults: { type: 'number', default: 200, description: 'Maximum bookmarks to return' },
      max_results: { type: 'number' },
    },
  },
};

export async function listBookmarksHandler(args: { limit?: number; maxResults?: number; max_results?: number }, ctx: ToolContext): Promise<unknown> {
  const maxResults = args?.maxResults || args?.max_results || 200;
  await ctx.updateStatus('Searching');

  if (typeof chrome !== 'undefined' && chrome.bookmarks) {
    const items = await listAllBookmarks(maxResults);
    return { ok: true, count: items.length, bookmarks: items };
  }

  return { ok: true, simulated: true, count: 0, bookmarks: [] };
}

register('list_bookmarks', LIST_BOOKMARKS_SCHEMA, listBookmarksHandler);
