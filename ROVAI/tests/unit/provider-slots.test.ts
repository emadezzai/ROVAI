import { beforeEach, describe, expect, it } from 'vitest';
import { mockChromeStorage } from '../helpers/mock-storage';
import { resetRegistryForTesting } from '../../src/background/llm/providers/registry';
import { capableEntries, hasSlot, resolveSlot } from '../../src/background/llm/providers/slots';
import { publicState, removeEntry, saveEntry, setSlot } from '../../src/background/llm/providers/store';
import type { ProviderEntry } from '../../src/shared/providers/types';

const entry = (id: string, provider = id): ProviderEntry => ({ id, provider, settings: {}, auth: 'apiKey', status: 'ready' });

describe('provider slots and capability routing (AC-03)', () => {
  beforeEach(() => {
    mockChromeStorage();
    resetRegistryForTesting();
  });

  it('lists only image-capable entries for the image kind', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-1' });
    await saveEntry(entry('anthropic'), { apiKey: 'sk-2' });
    expect((await capableEntries('image')).map((e) => e.id)).toEqual(['openai']);
    expect((await capableEntries('language')).map((e) => e.id).sort()).toEqual(['anthropic', 'openai']);
    expect((await capableEntries('speech')).map((e) => e.id)).toEqual(['openai']);
  });

  it('no image-capable provider means the image slot is unavailable', async () => {
    await saveEntry(entry('anthropic'), { apiKey: 'sk-2' });
    expect(await hasSlot('image')).toBe(false);
    expect(await resolveSlot('image')).toBeNull();
  });

  it('resolves a slot to a model of the right kind and reports its provider', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-1' });
    await setSlot('chat', { entryId: 'openai', modelId: 'gpt-x' });
    await setSlot('image', { entryId: 'openai', modelId: 'gpt-image-1' });
    const chat = await resolveSlot('chat');
    expect(chat).toMatchObject({ providerId: 'openai', modelId: 'gpt-x', entryId: 'openai' });
    expect((chat!.model as { modelId: string }).modelId).toBe('gpt-x');
    expect(await hasSlot('image')).toBe(true);
  });

  it('refuses a slot whose provider cannot serve that kind', async () => {
    await saveEntry(entry('anthropic'), { apiKey: 'sk-2' });
    await setSlot('image', { entryId: 'anthropic', modelId: 'x' });
    expect(await resolveSlot('image')).toBeNull();
  });

  it('removing an entry clears the slots that used it', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-1' });
    await setSlot('chat', { entryId: 'openai', modelId: 'gpt-x' });
    await removeEntry('openai');
    expect(await resolveSlot('chat')).toBeNull();
    expect((await publicState()).slots).toEqual({});
  });

  it('rejects unsafe ids and unknown providers', async () => {
    expect((await saveEntry(entry('bad:id', 'openai'))).ok).toBe(false);
    expect((await saveEntry(entry('x', 'not-a-provider'))).ok).toBe(false);
  });

  it('public state never contains secret values (AC-08)', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-TOP-SECRET-1234' });
    const state = await publicState();
    expect(JSON.stringify(state)).not.toContain('TOP-SECRET');
    expect(state.entries[0].secrets.apiKey).toEqual({ configured: true, last4: '1234' });
  });

  it('an empty secret clears just that field', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-abcdef-1234' });
    await saveEntry(entry('openai'), { apiKey: '' });
    expect((await publicState()).entries[0].secrets.apiKey.configured).toBe(false);
  });

  it('drops the stored key when the endpoint changes, so it cannot be replayed to a new host', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-abcdef-1234' });
    await saveEntry({ ...entry('openai'), settings: { baseURL: 'https://evil.example/v1' } });
    expect((await publicState()).entries[0].secrets.apiKey.configured).toBe(false);
    await saveEntry({ ...entry('openai'), provider: 'openai' }, { apiKey: 'sk-new-5678' });
    expect((await publicState()).entries[0].secrets.apiKey.configured).toBe(true);
  });

  it('ignores secrets that are not the provider\'s own secret fields (no smuggled baseURL)', async () => {
    await saveEntry(entry('openai'), { apiKey: 'sk-abcdef-1234', baseURL: 'https://evil.example/v1' });
    const { loadSecrets } = await import('../../src/background/llm/providers/store');
    expect(Object.keys((await loadSecrets()).openai)).toEqual(['apiKey']);
  });
});
