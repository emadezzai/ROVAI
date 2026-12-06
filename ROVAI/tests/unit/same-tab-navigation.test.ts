import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { openPageHandler } from '../../src/background/tools/open-page';
import { tabManager } from '../../src/background/tabs/manager';

describe('Same-tab navigation by default', () => {
  let origChrome: unknown;

  beforeEach(() => {
    origChrome = (globalThis as { chrome?: unknown }).chrome;
    (globalThis as { chrome?: unknown }).chrome = {
      tabs: {
        get: vi.fn().mockResolvedValue({ id: 77, url: 'https://www.youtube.com/watch?v=abc' }),
        query: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ id: 77 }),
      },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    (globalThis as { chrome?: unknown }).chrome = origChrome;
  });

  it('open_page navigates the current active web tab by default instead of opening a new tab', async () => {
    const navSpy = vi.spyOn(tabManager, 'navigateTab').mockResolvedValue(undefined);
    const openSpy = vi.spyOn(tabManager, 'openTab').mockResolvedValue({ id: 88 } as chrome.tabs.Tab);

    const ctx = {
      taskId: 't-yt',
      activeTabId: 77,
      sidecarTabId: null,
      updateStatus: vi.fn().mockResolvedValue(undefined),
      broadcast: vi.fn(),
      log: vi.fn(),
      resolveTabId: vi.fn().mockResolvedValue(77),
    };

    const res = (await openPageHandler(
      { url: 'https://www.youtube.com/results?search_query=software+testing' },
      ctx as never,
    )) as { ok?: boolean; tabId?: number; sameTab?: boolean };

    expect(res.ok).toBe(true);
    expect(res.tabId).toBe(77);
    expect(res.sameTab).toBe(true);
    expect(navSpy).toHaveBeenCalledWith(77, 'https://www.youtube.com/results?search_query=software+testing');
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('open_page still opens a new tab when newTab: true is explicitly requested', async () => {
    const navSpy = vi.spyOn(tabManager, 'navigateTab').mockResolvedValue(undefined);
    const openSpy = vi.spyOn(tabManager, 'openTab').mockResolvedValue({ id: 88 } as chrome.tabs.Tab);
    vi.spyOn(tabManager, 'queryTabs').mockResolvedValue([]);

    const ctx = {
      taskId: 't-yt-2',
      activeTabId: 77,
      sidecarTabId: null,
      updateStatus: vi.fn().mockResolvedValue(undefined),
      broadcast: vi.fn(),
      log: vi.fn(),
      resolveTabId: vi.fn().mockResolvedValue(77),
    };

    const res = (await openPageHandler(
      { url: 'https://www.youtube.com/results?search_query=software+testing', newTab: true },
      ctx as never,
    )) as { ok?: boolean; tabId?: number };

    expect(res.ok).toBe(true);
    expect(res.tabId).toBe(88);
    expect(openSpy).toHaveBeenCalled();
    expect(navSpy).not.toHaveBeenCalled();
  });
});
