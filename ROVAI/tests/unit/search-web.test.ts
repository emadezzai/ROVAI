import { describe, it, expect, afterEach, vi } from 'vitest';
import { get as getTool } from '../../src/background/tools/registry';
import { createToolContext } from '../../src/background/tools/context';
import { parseDdgHtml } from '../../src/background/tools/search-web';

const SAMPLE = `
<div class="result results_links results_links_deep web-result">
  <div class="links_main">
    <a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpage&amp;rut=abc">Example <b>Page</b></a>
    <a class="result__snippet" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpage">This is the <b>snippet</b> text.</a>
  </div>
</div>
<div class="result">
  <a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Ffoo.org%2F">Foo Org</a>
  <a class="result__snippet" href="#">Foo description</a>
</div>
`;

describe('search_web', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as any).chrome;
  });

  describe('parseDdgHtml', () => {
    it('extracts title, unwrapped url, and snippet', () => {
      const out = parseDdgHtml(SAMPLE, 10);
      expect(out).toHaveLength(2);
      expect(out[0]).toEqual({
        title: 'Example Page',
        url: 'https://example.com/page',
        snippet: 'This is the snippet text.',
      });
      expect(out[1].url).toBe('https://foo.org/');
    });

    it('respects the limit', () => {
      expect(parseDdgHtml(SAMPLE, 1)).toHaveLength(1);
    });

    it('returns [] for markup with no results', () => {
      expect(parseDdgHtml('<html><body>nothing</body></html>', 5)).toEqual([]);
    });
  });

  describe('handler', () => {
    it('fetches DDG and returns parsed results', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(SAMPLE) });
      vi.stubGlobal('fetch', fetchMock);
      const res: any = await getTool('search_web')!.handler({ query: 'example', max_results: 5 }, createToolContext());
      expect(res.ok).toBe(true);
      expect(res.count).toBe(2);
      expect(res.results[0].url).toBe('https://example.com/page');
      expect(fetchMock.mock.calls[0][0]).toContain('duckduckgo.com');
    });

    it('errors on missing query', async () => {
      const res: any = await getTool('search_web')!.handler({}, createToolContext());
      expect(res.ok).toBe(false);
    });

    it('surfaces a non-ok HTTP status', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503, text: () => Promise.resolve('') }));
      const res: any = await getTool('search_web')!.handler({ query: 'x' }, createToolContext());
      expect(res.ok).toBe(false);
      expect(res.error).toContain('503');
    });
  });
});
