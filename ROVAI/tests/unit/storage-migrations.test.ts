import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { runMigrations } from '../../src/shared/storage/migrations';
import * as local from '../../src/shared/storage/local';

describe('14.T6 — Unit test: Storage Schema Migrations', () => {
  let mockLocalStore: Record<string, unknown> = {};

  beforeEach(() => {
    mockLocalStore = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: async (key: string | null) => {
            if (key === null) return { ...mockLocalStore };
            return { [key]: mockLocalStore[key] };
          },
          set: async (items: Record<string, unknown>) => {
            Object.assign(mockLocalStore, items);
          },
          remove: async (key: string) => {
            delete mockLocalStore[key];
          },
          clear: async () => {
            mockLocalStore = {};
          },
        },
      },
    };
  });

  it('runs migrations from version 0 to 1 and updates schemaVersion', async () => {
    expect(await local.get('schemaVersion')).toBeNull();

    const newVersion = await runMigrations();
    expect(newVersion).toBe(1);
    expect(await local.get('schemaVersion')).toBe(1);
  });

  it('skips migrations if already at latest version', async () => {
    await local.set('schemaVersion', 1);
    const version = await runMigrations();
    expect(version).toBe(1);
  });
});
