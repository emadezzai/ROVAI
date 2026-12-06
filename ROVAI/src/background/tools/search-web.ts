import { register } from './registry';
import type { ToolContext } from './context';

export const SEARCH_WEB_SCHEMA = {
  description:
    'Search the public web and return a ranked list of results (title, URL, snippet). ' +
    'Use this to find pages the user has not visited. Follow up with browser_get_url_content ' +
    'or open_page on the results you need.',
  input_schema: {
    type: 'object' as const,
    properties: {
      query: { type: 'string', description: 'Search query' },
      max_results: { type: 'number', default: 8, description: 'Number of results to return (1-20)' },
    },
    required: ['query'],
  },
};

const DDG_HTML = 'https://html.duckduckgo.com/html/';

function decodeEntities(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function unwrapDdgUrl(href: string): string {
  // DDG wraps results as //duckduckgo.com/l/?uddg=<encoded>&rut=...
  try {
    const abs = href.startsWith('//') ? `https:${href}` : href;
    const u = new URL(abs, 'https://duckduckgo.com');
    const uddg = u.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    return abs;
  } catch {
    return href;
  }
}

export function parseDdgHtml(html: string, limit: number): Array<{ title: string; url: string; snippet: string }> {
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  const anchorRe = /<a\b[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe = /<a\b[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

  const snippets: string[] = [];
  let sm: RegExpExecArray | null;
  while ((sm = snippetRe.exec(html)) !== null) {
    snippets.push(decodeEntities(sm[1]));
  }

  let am: RegExpExecArray | null;
  let i = 0;
  while ((am = anchorRe.exec(html)) !== null && results.length < limit) {
    const url = unwrapDdgUrl(am[1]);
    const title = decodeEntities(am[2]);
    if (!title || !/^https?:/i.test(url)) {
      i++;
      continue;
    }
    results.push({ title, url, snippet: snippets[i] || '' });
    i++;
  }
  return results;
}

export async function searchWebHandler(args: { query?: string; numResults?: number; maxResults?: number; max_results?: number }, ctx: ToolContext): Promise<unknown> {
  const query = (args?.query || '').trim();
  if (!query) return { ok: false, error: 'query is required' };
  const limit = Math.min(Math.max(Number(args?.max_results) || 8, 1), 20);

  await ctx.updateStatus('Searching');

  try {
    const res = await fetch(DDG_HTML, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        // DDG serves the lite HTML variant to non-JS clients
        'User-Agent': 'Mozilla/5.0 (compatible; ROVAI/0.1; +https://minimax.io)',
      },
      body: new URLSearchParams({ q: query, kl: 'wt-wt' }).toString(),
      credentials: 'omit',
    });

    if (!res.ok) {
      return { ok: false, error: `Search HTTP ${res.status}`, query };
    }
    const html = await res.text();
    const results = parseDdgHtml(html, limit);
    return { ok: true, query, count: results.length, results };
  } catch (err) {
    ctx.log('warn', `search_web failed for "${query}"`, err);
    return { ok: false, error: err instanceof Error ? err.message : String(err), query };
  }
}

register('search_web', SEARCH_WEB_SCHEMA, searchWebHandler);
