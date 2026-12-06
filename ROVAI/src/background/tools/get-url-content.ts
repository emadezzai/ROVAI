import { register } from './registry';
import type { ToolContext } from './context';
import { extractPdfFromUrl, looksLikePdf } from '../../shared/pdf/extract';

export const GET_URL_CONTENT_SCHEMA = {
  description: 'Fetch and extract readable text and structure from a given URL.',
  input_schema: {
    type: 'object' as const,
    properties: {
      url: { type: 'string', description: 'Web page URL to fetch' },
      maxTokens: { type: 'number', default: 50000 },
      max_tokens: { type: 'number' },
      includeLinks: { type: 'boolean', default: true },
      include_links: { type: 'boolean' },
    },
    required: ['url'],
  },
};

export async function getUrlContentHandler(
  args: { url?: string; maxTokens?: number; max_tokens?: number; includeLinks?: boolean; include_links?: boolean },
  ctx: ToolContext,
): Promise<unknown> {
  const url = args?.url;
  if (!url) {
    throw new Error('URL is required for get_url_content');
  }

  await ctx.updateStatus('Reading');

  try {
    if (looksLikePdf(url)) {
      const pdf = await extractPdfFromUrl(url);
      if (pdf.ok) {
        return { ok: true, url, title: url.split('/').pop() ?? 'PDF', text: pdf.text, isPdf: true, pages: pdf.pages };
      }
      // Fall through to the HTML path on extraction failure — some sites serve
      // .pdf URLs as HTML error pages.
    }

    const res = await fetch(url, { credentials: 'omit' });
    const html = await res.text();

    // Clean scripts, styles, and extract text/headings
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    const cleaned = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const maxTokens = args?.maxTokens || args?.max_tokens || 50000;
    const maxChars = maxTokens * 4;
    const text = cleaned.length > maxChars ? cleaned.slice(0, maxChars) + '...' : cleaned;

    return {
      ok: true,
      url,
      title,
      text,
      status: res.status,
    };
  } catch (err) {
    ctx.log('warn', `getUrlContent failed for url=${url}`, err);
    return {
      ok: false,
      url,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

register('get_url_content', GET_URL_CONTENT_SCHEMA, getUrlContentHandler);
register('browser_get_url_content', GET_URL_CONTENT_SCHEMA, getUrlContentHandler);
