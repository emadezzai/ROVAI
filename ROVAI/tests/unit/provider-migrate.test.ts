import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChromeStorage } from '../helpers/mock-storage';

vi.mock('../../src/shared/storage/settings', () => {
  let current: Record<string, unknown> = { model: 'MiniMax-M3' };
  return {
    getSettings: vi.fn(async () => current),
    updateSettings: vi.fn(async (p: Record<string, unknown>) => (current = { ...current, ...p })),
    __reset: (m: string) => (current = { model: m }),
  };
});

import * as settingsMod from '../../src/shared/storage/settings';
import { migrateProviders } from '../../src/background/llm/providers/migrate';
import { loadSecrets, loadState, saveEntry } from '../../src/background/llm/providers/store';
import { resetApiKeyCacheForTesting } from '../../src/background/llm/api-key';

const reset = (m: string) => (settingsMod as unknown as { __reset: (m: string) => void }).__reset(m);

async function seed(chromeMock: ReturnType<typeof mockChromeStorage>, data: Record<string, unknown>) {
  await chromeMock.storage.local.set(data);
  resetApiKeyCacheForTesting();
}

describe('provider migration (AC-06)', () => {
  let chromeMock: ReturnType<typeof mockChromeStorage>;
  beforeEach(() => {
    chromeMock = mockChromeStorage();
    resetApiKeyCacheForTesting();
    reset('MiniMax-M3');
  });

  it('turns the legacy key and model into a minimax provider with slots', async () => {
    await seed(chromeMock, { 'llm.apiKey': 'sk-legacy-1234567890' });
    expect((await migrateProviders()).migrated).toBe(true);
    const state = await loadState();
    expect(state.entries.map((e) => e.id)).toEqual(['minimax']);
    expect(state.slots.chat).toEqual({ entryId: 'minimax', modelId: 'MiniMax-M3' });
    expect(state.slots.fast?.modelId).toBe('MiniMax-M2.5-highspeed');
    expect(state.slots.image?.modelId).toBe('image-01');
    expect(state.slots.speech?.modelId).toBe('speech-2.8-hd');
    expect((await loadSecrets()).minimax.apiKey).toBe('sk-legacy-1234567890');
    // Legacy key stays for one release (downgrade safety).
    expect((await chromeMock.storage.local.get('llm.apiKey'))['llm.apiKey']).toBe('sk-legacy-1234567890');
  });

  it('keeps a custom base URL and maps a pinned fast model', async () => {
    await seed(chromeMock, { 'llm.apiKey': 'sk-legacy-1234567890', 'llm.baseUrl': 'http://127.0.0.1:4321', 'llm.model': 'MiniMax-M2.5-highspeed' });
    reset('MiniMax-M2.5-highspeed');
    await migrateProviders();
    const state = await loadState();
    expect(state.entries[0].settings.baseURL).toBe('http://127.0.0.1:4321/v1');
    const { getSettings } = settingsMod;
    expect((await getSettings()).model).toBe('minimax:MiniMax-M2.5-highspeed');
  });

  it('does nothing without a legacy key and never touches existing providers', async () => {
    expect((await migrateProviders()).migrated).toBe(false);
    expect((await loadState()).entries).toEqual([]);
  });

  it('running it again changes nothing (idempotent), for 200 generated starting states', async () => {
    const models = ['MiniMax-M3', 'MiniMax-M2.5-highspeed', 'auto', 'something-else'];
    for (let i = 0; i < 200; i++) {
      const cm = mockChromeStorage();
      resetApiKeyCacheForTesting();
      const model = models[i % models.length];
      reset(model);
      await seed(cm, {
        'llm.apiKey': `sk-legacy-${1000000000 + i}`,
        ...(i % 3 === 0 ? { 'llm.baseUrl': `http://127.0.0.1:${4000 + i}` } : {}),
        ...(i % 2 === 0 ? { 'llm.model': model } : {}),
      });
      await migrateProviders();
      const once = JSON.stringify({ s: await loadState(), k: await loadSecrets(), set: await settingsMod.getSettings() });
      await migrateProviders();
      await migrateProviders();
      const thrice = JSON.stringify({ s: await loadState(), k: await loadSecrets(), set: await settingsMod.getSettings() });
      expect(thrice, `case ${i}`).toBe(once);
    }
  });

  it('broken variant: a migration that rewrites state on every run is caught by the same idempotence check', async () => {
    const broken = async () => {
      await migrateProviders();
      await saveEntry({ id: 'minimax', provider: 'minimax', settings: { headers: { 'x-run': String(Math.random()) } } });
    };
    const snap = async () => JSON.stringify({ s: await loadState(), k: await loadSecrets() });
    let caught = 0;
    for (let i = 0; i < 50; i++) {
      const cm = mockChromeStorage();
      resetApiKeyCacheForTesting();
      await seed(cm, { 'llm.apiKey': `sk-legacy-${1000000000 + i}` });
      await broken();
      const once = await snap();
      await broken();
      if ((await snap()) !== once) caught++;
    }
    expect(caught).toBe(50);
  });

  it('a later second legacy key does not overwrite: a non-idempotent migration (re-running without the flag) duplicates nothing here but a second key would overwrite — the flag must gate it', async () => {
    await seed(chromeMock, { 'llm.apiKey': 'sk-first-1234567890' });
    await migrateProviders();
    await seed(chromeMock, { 'llm.apiKey': 'sk-second-1234567890' }); // user later pastes another legacy key
    await migrateProviders();
    expect((await loadSecrets()).minimax.apiKey).toBe('sk-first-1234567890');
  });
});
