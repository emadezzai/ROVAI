import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deriveKey, encrypt } from '../../src/shared/storage/encryption';
import { migrateApiKeyV2 } from '../../src/background/llm/migrate-key';
import { resetApiKeyCacheForTesting } from '../../src/background/llm/api-key';

function installChromeMock() {
  const stores: Record<'local' | 'session' | 'sync', Record<string, unknown>> = {
    local: {},
    session: {},
    sync: {},
  };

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
      Object.assign(stores[area], obj);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete stores[area][k];
    }),
  });

  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: makeArea('local'),
      session: makeArea('session'),
      sync: makeArea('sync'),
      onChanged: { addListener: vi.fn() },
    },
  };

  return stores;
}

describe('migrateApiKeyV2', () => {
  let stores: ReturnType<typeof installChromeMock>;

  beforeEach(() => {
    stores = installChromeMock();
    resetApiKeyCacheForTesting();
  });

  it('migrates sync plaintext key, clears sync.settings.apiKey, and is idempotent', async () => {
    stores.sync.settings = { apiKey: 'sk-sync-plain-1234567890', theme: 'dark' };
    stores.local.schemaVersion = 1;

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-sync-plain-1234567890');
    expect((stores.sync.settings as Record<string, unknown>).apiKey).toBeUndefined();
    expect((stores.sync.settings as Record<string, unknown>).theme).toBe('dark');
    expect(stores.local.schemaVersion).toBe(2);

    // Run twice -> idempotent
    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-sync-plain-1234567890');
  });

  it('migrates session plaintext key and model/baseUrl, clearing session', async () => {
    stores.session['llm.apiKey'] = 'sk-session-plain-123456';
    stores.session['llm.model'] = 'MiniMax-M3';
    stores.session['llm.baseUrl'] = 'http://127.0.0.1:4000';

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-session-plain-123456');
    expect(stores.local['llm.model']).toBe('MiniMax-M3');
    expect(stores.local['llm.baseUrl']).toBe('http://127.0.0.1:4000');
    expect(stores.session['llm.apiKey']).toBeUndefined();
    expect(stores.session['llm.model']).toBeUndefined();
    expect(stores.session['llm.baseUrl']).toBeUndefined();
    expect(stores.local.schemaVersion).toBe(2);
  });

  it('decrypts legacy session ciphertext encrypted with rovai-auth-key-v1', async () => {
    const key = await deriveKey('rovai-auth-key-v1');
    const cipher = await encrypt('sk-cipher-secret-123456', key);
    stores.session['llm.apiKey'] = cipher;

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-cipher-secret-123456');
    expect(stores.session['llm.apiKey']).toBeUndefined();
  });

  it('decrypts legacy local ciphertext encrypted with rovai-auth-key-v1', async () => {
    const key = await deriveKey('rovai-auth-key-v1');
    const cipher = await encrypt('sk-local-cipher-987654', key);
    stores.local['llm.apiKey'] = cipher;

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-local-cipher-987654');
  });

  it('rejects undecryptable ciphertext-looking value instead of storing it as plaintext', async () => {
    const otherKey = await deriveKey('wrong-seed');
    const badCipher = await encrypt('sk-unreachable-123456', otherKey);
    stores.local['llm.apiKey'] = badCipher;

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBeUndefined();
    expect(stores.local.schemaVersion).toBe(2);
  });

  it('keeps an existing plaintext local key that is already in v2 format, even if it is not a valid legacy key', async () => {
    stores.local['llm.apiKey'] = 'mock';

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('mock');
    expect(stores.local.schemaVersion).toBe(2);
  });

  it('sync wins when both sync and session hold different keys', async () => {
    stores.sync.settings = { apiKey: 'sk-sync-wins-12345678' };
    stores.session['llm.apiKey'] = 'sk-session-loses-9999';

    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBe('sk-sync-wins-12345678');
    expect(stores.session['llm.apiKey']).toBeUndefined();
  });

  it('handles empty state cleanly', async () => {
    await migrateApiKeyV2();
    expect(stores.local['llm.apiKey']).toBeUndefined();
    expect(stores.local.schemaVersion).toBe(2);
  });
});
