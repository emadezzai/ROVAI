import { beforeEach, describe, expect, it } from 'vitest';
import { mockChromeStorage } from '../helpers/mock-storage';
import { allowsReasoning, resolveLanguageModel } from '../../src/background/llm/providers/resolver';
import { resetRegistryForTesting } from '../../src/background/llm/providers/registry';
import { saveEntry, setSlot } from '../../src/background/llm/providers/store';

describe('model resolver', () => {
  beforeEach(() => {
    mockChromeStorage();
    resetRegistryForTesting();
  });

  it('gates reasoning per provider/model', () => {
    expect(allowsReasoning('minimax', 'MiniMax-M2.5-highspeed')).toBe(false);
    expect(allowsReasoning('minimax', 'MiniMax-M3')).toBe(true);
    expect(allowsReasoning('openai', 'o3')).toBe(true);
  });

  it('fails with a clear message when no provider is configured', async () => {
    await expect(resolveLanguageModel({ slot: 'chat' })).rejects.toThrow(/Settings → Providers/);
  });

  it('resolves the slot choice, then an explicit entry:model ref, then a bare id on the slot provider', async () => {
    await saveEntry({ id: 'openai', provider: 'openai', settings: {} }, { apiKey: 'sk-1' });
    await saveEntry({ id: 'claude', provider: 'anthropic', settings: {} }, { apiKey: 'sk-2' });
    await setSlot('chat', { entryId: 'openai', modelId: 'gpt-x' });
    await setSlot('fast', { entryId: 'claude', modelId: 'haiku-x' });

    expect(await resolveLanguageModel({ slot: 'chat' })).toMatchObject({ providerId: 'openai', modelId: 'gpt-x' });
    expect(await resolveLanguageModel({ slot: 'fast' })).toMatchObject({ providerId: 'anthropic', modelId: 'haiku-x' });
    expect(await resolveLanguageModel({ slot: 'chat', model: 'claude:opus-y' })).toMatchObject({ providerId: 'anthropic', modelId: 'opus-y' });
    expect(await resolveLanguageModel({ slot: 'chat', model: 'gpt-other' })).toMatchObject({ providerId: 'openai', modelId: 'gpt-other' });
    expect(await resolveLanguageModel({ slot: 'agent' })).toMatchObject({ modelId: 'gpt-x' });
  });

  it('keeps model ids that contain a colon (Ollama tags) on the right provider', async () => {
    await saveEntry({ id: 'local', provider: 'ollama', settings: { baseURL: 'http://localhost:11434/api' } });
    await setSlot('chat', { entryId: 'local', modelId: 'llama3:8b' });
    expect(await resolveLanguageModel({ slot: 'chat' })).toMatchObject({ providerId: 'ollama', modelId: 'llama3:8b' });
  });

  it('explicit credentials use an Anthropic-wire endpoint (tests, unsaved key check)', async () => {
    const r = await resolveLanguageModel({ apiKey: 'sk-test-123456', baseURL: 'http://127.0.0.1:1234', model: 'MiniMax-M3' });
    expect(r).toMatchObject({ providerId: 'minimax', modelId: 'MiniMax-M3', reasoning: true });
  });
});
