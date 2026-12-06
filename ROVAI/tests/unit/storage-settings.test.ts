import { describe, it, expect, beforeEach } from 'vitest';
import {
  getSettings,
  updateSettings,
  resetSettingsCache,
} from '../../src/shared/storage/settings';

describe('14.T5 — Unit test: Storage Settings', () => {
  let mockSyncStore: Record<string, unknown> = {};

  beforeEach(() => {
    mockSyncStore = {};
    resetSettingsCache();
    (globalThis as any).chrome = {
      storage: {
        sync: {
          get: async (key: string) => ({ [key]: mockSyncStore[key] }),
          set: async (items: Record<string, unknown>) => {
            Object.assign(mockSyncStore, items);
          },
          remove: async (key: string) => {
            delete mockSyncStore[key];
          },
          clear: async () => {
            mockSyncStore = {};
          },
        },
        onChanged: {
          addListener: () => {},
          removeListener: () => {},
        },
      },
    };
  });

  it('returns default settings when store is empty', async () => {
    const s = await getSettings();
    expect(s.model).toBe('default');
    expect(s.theme).toBe('system');
  });

  it('updates settings and persists to sync store and cache', async () => {
    const updated = await updateSettings({
      model: 'MiniMax-M3-Pro',
      theme: 'dark',
    });

    expect(updated.model).toBe('MiniMax-M3-Pro');
    expect(updated.theme).toBe('dark');

    // Confirm persisted in store
    const stored = (mockSyncStore['settings'] as any);
    expect(stored.theme).toBe('dark');

    // Subsequent getSettings retrieves cached/stored value
    const fresh = await getSettings();
    expect(fresh.theme).toBe('dark');
  });
});
