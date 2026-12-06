import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchHistory, getMostVisited } from '../../src/background/tabs/history';

describe('11.T2 — History Search', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('searches history with query and filters properly', async () => {
    const mockSearchResults = [
      {
        id: 'h1',
        url: 'https://github.com/rovai/repo',
        title: 'GitHub ROVAI Repository',
        lastVisitTime: 1700000000000,
        visitCount: 12,
        typedCount: 3,
      },
      {
        id: 'h2',
        url: 'https://github.com/other/repo',
        title: 'Other GitHub Project',
        lastVisitTime: 1699990000000,
        visitCount: 2,
        typedCount: 1,
      },
    ];

    (globalThis as any).chrome = {
      history: {
        search: vi.fn().mockResolvedValue(mockSearchResults),
      },
    };

    const results = await searchHistory({
      query: 'github',
      maxResults: 5,
      since: '2026-01-01',
    });

    expect(chrome.history.search).toHaveBeenCalledWith({
      text: 'github',
      maxResults: 5,
      startTime: new Date('2026-01-01').getTime(),
    });

    expect(results).toHaveLength(2);
    expect(results[0].title).toBe('GitHub ROVAI Repository');
    expect(results[0].url).toBe('https://github.com/rovai/repo');
    expect(results[0].visitCount).toBe(12);
  });

  it('retrieves visit details via getMostVisited', async () => {
    (globalThis as any).chrome = {
      history: {
        getVisits: vi.fn().mockImplementation(({ url: _url }: { url: string }) => {
          return Promise.resolve([
            {
              visitId: 'v-1',
              visitTime: 1700001000000,
              referringVisitId: '0',
              transition: 'link',
            },
          ]);
        }),
      },
    };

    const visits = await getMostVisited(['https://github.com']);
    expect(chrome.history.getVisits).toHaveBeenCalledWith({ url: 'https://github.com' });
    expect(visits).toHaveLength(1);
    expect(visits[0].url).toBe('https://github.com');
    expect(visits[0].visitId).toBe('v-1');
  });

  it('returns empty array when chrome.history is unavailable', async () => {
    (globalThis as any).chrome = {};
    const results = await searchHistory({ query: 'test' });
    expect(results).toEqual([]);

    const visits = await getMostVisited(['https://example.com']);
    expect(visits).toEqual([]);
  });
});
