import { describe, it, expect, beforeEach } from 'vitest';
import * as local from '../../src/shared/storage/local';
import { z } from 'zod';

describe('14.T2 — Unit test: Local Storage Wrapper', () => {
  let mockStore: Record<string, unknown> = {};

  beforeEach(() => {
    mockStore = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: async (keys: string | null) => {
            if (keys === null) return { ...mockStore };
            if (typeof keys === 'string') return { [keys]: mockStore[keys] };
            return {};
          },
          set: async (items: Record<string, unknown>) => {
            Object.assign(mockStore, items);
          },
          remove: async (key: string) => {
            delete mockStore[key];
          },
          clear: async () => {
            mockStore = {};
          },
        },
      },
    };
  });

  it('sets and gets value from local storage', async () => {
    await local.set('user_name', 'ROVAITester');
    const val = await local.get<string>('user_name');
    expect(val).toBe('ROVAITester');
  });

  it('validates schema when provided to get()', async () => {
    await local.set('count', 42);
    const val = await local.get('count', z.number());
    expect(val).toBe(42);

    // Schema mismatch throws
    await expect(local.get('count', z.string())).rejects.toThrow();
  });

  it('removes a key from storage', async () => {
    await local.set('temp', 'to_delete');
    expect(await local.get('temp')).toBe('to_delete');

    await local.remove('temp');
    expect(await local.get('temp')).toBeNull();
  });

  it('lists items filtered by prefix', async () => {
    await local.set('task:1', 'run');
    await local.set('task:2', 'walk');
    await local.set('other:key', 'val');

    const tasks = await local.list('task:');
    expect(Object.keys(tasks)).toHaveLength(2);
    expect(tasks['task:1']).toBe('run');
    expect(tasks['other:key']).toBeUndefined();
  });
});
