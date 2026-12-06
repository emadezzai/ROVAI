import { describe, it, expect, vi, beforeEach } from 'vitest';

const tabs: Array<{ id: number; url: string; title: string; active: boolean; pinned: boolean; lastAccessed: number }> = [];

vi.stubGlobal('chrome', {
  tabs: {
    query: vi.fn(async () => tabs),
    remove: vi.fn(async () => {}),
    create: vi.fn(async () => ({})),
    sendMessage: vi.fn(async () => ({ ok: true, innerText: 'page preview text' })),
  },
  storage: {
    local: {
      get: vi.fn(async (k: string) => ({ [k]: store[k] ?? [] })),
      set: vi.fn(async (o: Record<string, unknown>) => Object.assign(store, o)),
    },
  },
});
const store: Record<string, unknown> = {};

import { findStaleTabs, saveCheckpoint, restoreCheckpoint, listCheckpoints } from '../../src/background/autophagy';

const DAY = 24 * 3_600_000;

beforeEach(() => {
  tabs.length = 0;
  for (const k of Object.keys(store)) delete store[k];
  vi.clearAllMocks();
});

describe('autophagy', () => {
  it('finds tabs idle beyond the threshold, skipping active/pinned', async () => {
    tabs.push(
      { id: 1, url: 'https://a.dev', title: 'A', active: false, pinned: false, lastAccessed: Date.now() - 2 * DAY },
      { id: 2, url: 'https://b.dev', title: 'B', active: true, pinned: false, lastAccessed: Date.now() - 2 * DAY },
      { id: 3, url: 'https://c.dev', title: 'C', active: false, pinned: false, lastAccessed: Date.now() },
    );
    const stale = await findStaleTabs(DAY);
    expect(stale.map((t) => t.id)).toEqual([1]);
  });

  it('save + restore checkpoint round-trips tab urls', async () => {
    tabs.push(
      { id: 1, url: 'https://a.dev', title: 'A', active: true, pinned: false, lastAccessed: Date.now() },
      { id: 2, url: 'https://b.dev', title: 'B', active: false, pinned: false, lastAccessed: Date.now() },
    );
    const cp = await saveCheckpoint('research');
    expect('id' in cp && cp.id).toMatch(/^cp-/);
    const cps = await listCheckpoints();
    expect(cps).toHaveLength(1);
    expect(cps[0].tabs).toHaveLength(2);

    const res = await restoreCheckpoint(cps[0].id);
    expect(res.ok).toBe(true);
    expect(res.restored).toBe(2);
    expect(chrome.tabs.create).toHaveBeenCalledTimes(2);
  });

  it('restore fails cleanly on unknown id', async () => {
    expect((await restoreCheckpoint('nope')).ok).toBe(false);
  });
});
