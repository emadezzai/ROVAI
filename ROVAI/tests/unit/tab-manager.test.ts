import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TabManager } from '../../src/background/tabs/manager';
import { TabGroupManager } from '../../src/background/tabs/groups';
import { getRecentlyClosed, restoreSession } from '../../src/background/tabs/recently-closed';

describe('11.Unit — TabManager & TabGroupManager & Sessions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('TabManager opens, closes, duplicates, pins, and mutes tabs', async () => {
    const mockTab = { id: 42, url: 'https://test.com', active: true, pinned: false };

    (globalThis as any).chrome = {
      tabs: {
        create: vi.fn().mockResolvedValue(mockTab),
        remove: vi.fn().mockResolvedValue(undefined),
        update: vi.fn().mockImplementation((_id, props) =>
          Promise.resolve({
            ...mockTab,
            ...props,
            mutedInfo: props.muted !== undefined ? { muted: props.muted } : undefined,
          }),
        ),
        duplicate: vi.fn().mockResolvedValue({ ...mockTab, id: 43 }),
        get: vi.fn().mockResolvedValue(mockTab),
        query: vi.fn().mockResolvedValue([mockTab]),
        move: vi.fn().mockResolvedValue([mockTab]),
      },
    };

    const mgr = new TabManager();
    const created = await mgr.openTab('https://test.com', { active: true });
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://test.com', active: true });
    expect(created.id).toBe(42);

    await mgr.closeTabs([42]);
    expect(chrome.tabs.remove).toHaveBeenCalledWith([42]);

    const duplicated = await mgr.duplicateTab(42);
    expect(chrome.tabs.duplicate).toHaveBeenCalledWith(42);
    expect(duplicated?.id).toBe(43);

    const pinned = await mgr.pinTab(42);
    expect(chrome.tabs.update).toHaveBeenCalledWith(42, { pinned: true });
    expect(pinned?.pinned).toBe(true);

    const muted = await mgr.muteTab(42);
    expect(chrome.tabs.update).toHaveBeenCalledWith(42, { muted: true });
    expect(muted?.mutedInfo?.muted).toBe(true);
  });

  it('TabManager waitForLoad resolves when tab is already complete', async () => {
    (globalThis as any).chrome = {
      tabs: {
        get: vi.fn().mockResolvedValue({ id: 10, status: 'complete' }),
        onUpdated: {
          addListener: vi.fn(),
          removeListener: vi.fn(),
        },
      },
    };

    const mgr = new TabManager();
    await expect(mgr.waitForLoad(10, 1000)).resolves.toBeUndefined();
  });

  it('TabGroupManager creates group, updates title/color, and ungroups', async () => {
    (globalThis as any).chrome = {
      tabs: {
        group: vi.fn().mockResolvedValue(101),
        ungroup: vi.fn().mockResolvedValue(undefined),
        query: vi.fn().mockResolvedValue([
          { id: 1, groupId: 101 },
          { id: 2, groupId: 101 },
        ]),
      },
      tabGroups: {
        update: vi.fn().mockResolvedValue({ id: 101, title: 'Dev Group', color: 'green' }),
        query: vi.fn().mockResolvedValue([{ id: 101, title: 'Dev Group', color: 'green' as any, windowId: 1 }]),
      },
    };

    const groupMgr = new TabGroupManager();
    const groupId = await groupMgr.createGroup([1, 2], { title: 'Dev Group', color: 'green' });
    expect(groupId).toBe(101);
    expect(chrome.tabs.group).toHaveBeenCalledWith({ tabIds: [1, 2] });
    expect(chrome.tabGroups.update).toHaveBeenCalledWith(101, { title: 'Dev Group', color: 'green' });

    const groups = await groupMgr.listGroups();
    expect(groups).toHaveLength(1);
    expect(groups[0].tabs).toHaveLength(2);

    await groupMgr.removeFromGroup([1]);
    expect(chrome.tabs.ungroup).toHaveBeenCalledWith([1]);
  });

  it('recently-closed retrieves closed sessions and restores session', async () => {
    (globalThis as any).chrome = {
      sessions: {
        getRecentlyClosed: vi.fn().mockResolvedValue([
          {
            lastModified: 1700000000000,
            tab: { sessionId: 's-1', url: 'https://rovai.app', title: 'ROVAI App', windowId: 1 },
          },
        ]),
        restore: vi.fn().mockResolvedValue({}),
      },
    };

    const closed = await getRecentlyClosed(10);
    expect(chrome.sessions.getRecentlyClosed).toHaveBeenCalledWith({ maxResults: 10 });
    expect(closed).toHaveLength(1);
    expect(closed[0].tab?.title).toBe('ROVAI App');

    await restoreSession('s-1');
    expect(chrome.sessions.restore).toHaveBeenCalledWith('s-1');
  });
});
