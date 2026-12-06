import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  searchBookmarks,
  getRecentBookmarks,
  createBookmark,
} from '../../src/background/tabs/bookmarks';

describe('11.T3 — Bookmark Tree Walk and Search', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('recursively walks bookmark tree and finds matches by title or url', async () => {
    const mockTree = [
      {
        id: '0',
        title: 'Root',
        children: [
          {
            id: '1',
            title: 'Bookmarks Bar',
            children: [
              {
                id: '10',
                title: 'GitHub Home',
                url: 'https://github.com',
                parentId: '1',
                dateAdded: 1700000000000,
              },
              {
                id: '11',
                title: 'ROVAI Browser',
                url: 'https://rovai.app/docs',
                parentId: '1',
                dateAdded: 1700000100000,
              },
              {
                id: '2',
                title: 'Development Folder',
                children: [
                  {
                    id: '20',
                    title: 'Repository List',
                    url: 'https://github.com/stars',
                    parentId: '2',
                    dateAdded: 1700000200000,
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    (globalThis as any).chrome = {
      bookmarks: {
        getTree: vi.fn().mockResolvedValue(mockTree),
      },
    };

    const githubResults = await searchBookmarks('github');
    expect(githubResults).toHaveLength(2);
    expect(githubResults.map((r) => r.id)).toEqual(['10', '20']);

    const cometResults = await searchBookmarks('rovai');
    expect(cometResults).toHaveLength(1);
    expect(cometResults[0].url).toBe('https://rovai.app/docs');

    const noMatches = await searchBookmarks('nonexistent');
    expect(noMatches).toHaveLength(0);
  });

  it('fetches recent bookmarks with getRecentBookmarks', async () => {
    const mockRecent = [
      { id: '101', title: 'Recent Page', url: 'https://example.com', dateAdded: 1700000500000 },
    ];

    (globalThis as any).chrome = {
      bookmarks: {
        getRecent: vi.fn().mockResolvedValue(mockRecent),
      },
    };

    const results = await getRecentBookmarks(5);
    expect(chrome.bookmarks.getRecent).toHaveBeenCalledWith(5);
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Recent Page');
  });

  it('creates bookmarks with createBookmark', async () => {
    const createdMock = { id: '999', title: 'New Bookmark', url: 'https://new.org' };
    (globalThis as any).chrome = {
      bookmarks: {
        create: vi.fn().mockResolvedValue(createdMock),
      },
    };

    const created = await createBookmark({
      url: 'https://new.org',
      title: 'New Bookmark',
      parentId: '1',
    });

    expect(chrome.bookmarks.create).toHaveBeenCalledWith({
      url: 'https://new.org',
      title: 'New Bookmark',
      parentId: '1',
    });
    expect(created?.id).toBe('999');
  });
});
