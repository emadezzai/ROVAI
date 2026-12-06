import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { getPageHtml } from '../capture/page-html';

export const GET_PAGE_HTML_SCHEMA = {
  description:
    'Get the raw outer HTML of a page (full markup, not the cleaned/structured read). ' +
    'Use when you need exact attributes, inline scripts, or hidden markup that browser_read strips.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabId: { type: 'number', description: 'Target tab. Defaults to the active tab.' },
      max_chars: { type: 'number', default: 200000, description: 'Truncate the returned HTML to this many characters.' },
    },
  },
};

export async function getPageHtmlHandler(args: { tabId?: number; maxLength?: number; max_chars?: number }, ctx: ToolContext): Promise<unknown> {
  await ctx.updateStatus('Reading_page');

  const tabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!tabId) return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found to read') };

  const maxChars = args?.max_chars || 200000;
  try {
    let html = await getPageHtml(tabId);
    const fullLength = html.length;
    let truncated = false;
    if (html.length > maxChars) {
      html = html.slice(0, maxChars);
      truncated = true;
    }
    return { ok: true, tabId, html, length: fullLength, truncated };
  } catch (err) {
    ctx.log('warn', 'get_page_html failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('get_page_html', GET_PAGE_HTML_SCHEMA, getPageHtmlHandler);
