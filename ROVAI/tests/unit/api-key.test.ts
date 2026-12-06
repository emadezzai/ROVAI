import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getApiKey,
  setApiKey,
  clearApiKey,
  apiKeyStatus,
  resetApiKeyCacheForTesting,
} from '../../src/background/llm/api-key';
import { getLLMConfig, setModelConfig } from '../../src/background/llm/config';

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

function installChromeMock() {
  const stores: Record<'local' | 'session' | 'sync', Record<string, unknown>> = {
    local: {},
    session: {},
    sync: {},
  };
  const listeners: Listener[] = [];

  const makeArea = (area: 'local' | 'session' | 'sync') => ({
    get: vi.fn(async (keys?: string | string[] | null) => {
      if (!keys) return { ...stores[area] };
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const k of list) {
        if (k in stores[area]) out[k] = stores[area][k];
      }
      return out;
    }),
    set: vi.fn(async (obj: Record<string, unknown>) => {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(obj)) {
        changes[k] = { oldValue: stores[area][k], newValue: v };
        stores[area][k] = v;
      }
      for (const fn of listeners) fn(changes, area);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const k of list) {
        if (k in stores[area]) {
          changes[k] = { oldValue: stores[area][k], newValue: undefined };
          delete stores[area][k];
        }
      }
      if (Object.keys(changes).length > 0) {
        for (const fn of listeners) fn(changes, area);
      }
    }),
  });

  const localArea = makeArea('local');
  const sessionArea = makeArea('session');
  const syncArea = makeArea('sync');

  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: localArea,
      session: sessionArea,
      sync: syncArea,
      onChanged: {
        addListener: (fn: Listener) => listeners.push(fn),
      },
    },
  };

  return { stores, localArea, sessionArea, syncArea };
}

describe('background/llm/api-key & config', () => {
  let mock: ReturnType<typeof installChromeMock>;

  beforeEach(() => {
    mock = installChromeMock();
    resetApiKeyCacheForTesting();
  });

  it('sets, gets, checks status, and clears API key', async () => {
    expect(await getApiKey()).toBeNull();
    expect(await apiKeyStatus()).toEqual({ configured: false, last4: null });

    await setApiKey('  sk-test-1234567890abcd  ');
    expect(await getApiKey()).toBe('sk-test-1234567890abcd');
    expect(await apiKeyStatus()).toEqual({ configured: true, last4: 'abcd' });
    expect(mock.stores.local['llm.apiKey']).toBe('sk-test-1234567890abcd');

    mock.stores.session['llm.apiKey'] = 'legacy';
    mock.stores.sync.settings = { apiKey: 'legacy-sync', theme: 'dark' };

    await clearApiKey();
    expect(await getApiKey()).toBeNull();
    expect(await apiKeyStatus()).toEqual({ configured: false, last4: null });
    expect(mock.stores.local['llm.apiKey']).toBeUndefined();
    expect(mock.stores.session['llm.apiKey']).toBeUndefined();
    expect((mock.stores.sync.settings as Record<string, unknown>).apiKey).toBeUndefined();
    expect((mock.stores.sync.settings as Record<string, unknown>).theme).toBe('dark');
  });

  it('rejects invalid keys (<10 chars or containing whitespace)', async () => {
    await expect(setApiKey('short')).rejects.toThrow('invalid-key');
    await expect(setApiKey('sk-has space-12345')).rejects.toThrow('invalid-key');
  });

  it('caches getApiKey() and invalidates on storage.onChanged', async () => {
    await setApiKey('sk-first-1234567890');
    mock.localArea.get.mockClear();

    expect(await getApiKey()).toBe('sk-first-1234567890');
    expect(mock.localArea.get).not.toHaveBeenCalled();

    await mock.localArea.set({ 'llm.apiKey': 'sk-second-9876543210' });
    expect(await getApiKey()).toBe('sk-second-9876543210');
  });

  it('getLLMConfig returns apiKey from getApiKey and model/baseUrl from local', async () => {
    await setApiKey('sk-config-1234567890');
    await setModelConfig({ model: 'MiniMax-M3', baseUrl: 'http://127.0.0.1:9999' });
    const cfg = await getLLMConfig();
    expect(cfg.apiKey).toBe('sk-config-1234567890');
    expect(cfg.model).toBe('MiniMax-M3');
    expect(cfg.baseUrl).toBe('http://127.0.0.1:9999');
  });
});
