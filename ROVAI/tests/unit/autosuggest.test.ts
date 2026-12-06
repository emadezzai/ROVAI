import { describe, it, expect, beforeEach, vi } from 'vitest';
import { autosuggest, handle } from '../../src/background/handlers/tab';

describe('autosuggest', () => {
  beforeEach(() => {
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [
          { id: 1, title: 'GitHub repo', url: 'https://github.com/x' },
          { id: 2, title: 'News', url: 'https://news.y' },
        ]),
      },
      history: {
        search: vi.fn(async () => [
          { title: 'GitHub', url: 'https://github.com' },
          { title: 'GitHub repo', url: 'https://github.com/x' }, // dup of open tab
        ]),
      },
      bookmarks: {
        search: vi.fn(async () => [
          { title: 'GitHub bookmark', url: 'https://github.com/saved' },
        ]),
      },
    });
  });

  it('returns matching tabs/history/bookmarks, deduped by url', async () => {
    const res = await autosuggest('github');
    const urls = res.map((s) => s.url);
    expect(urls).toContain('https://github.com/x');
    expect(urls).toContain('https://github.com');
    expect(urls).toContain('https://github.com/saved');
    expect(new Set(urls).size).toBe(urls.length);
    expect(res.find((s) => s.url === 'https://github.com/x')?.source).toBe('tab');
  });

  it('returns [] for empty query', async () => {
    expect(await autosuggest('  ')).toEqual([]);
  });

  it('handle() routes AUTOSUGGEST', async () => {
    const res = (await handle({ type: 'AUTOSUGGEST', payload: { query: 'news' } }, {} as never)) as {
      ok: boolean;
      suggestions: unknown[];
    };
    expect(res.ok).toBe(true);
    expect(res.suggestions.length).toBeGreaterThan(0);
  });
});
