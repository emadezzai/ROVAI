/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listModels } from '../../src/background/llm/providers/model-list';
import { classifyModel, pickDefault, toModelInfos } from '../../src/shared/providers/models';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('model lists fetched with the key', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('OpenAI-style providers: GET {base}/models with a Bearer key', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json({ data: [{ id: 'gpt-x' }, { id: 'text-embedding-3-small' }, { id: 'whisper-1' }, { id: 'gpt-image-1' }] }));
    vi.stubGlobal('fetch', f);
    const res = await listModels('openai', {}, { apiKey: 'sk-1' });
    expect(f).toHaveBeenCalledWith('https://api.openai.com/v1/models', expect.objectContaining({ headers: { Authorization: 'Bearer sk-1' } }));
    expect(res).toMatchObject({ ok: true, source: 'api' });
    if (res.ok) expect(Object.fromEntries(res.models.map((m) => [m.id, m.kind]))).toEqual({
      'gpt-x': 'language', 'text-embedding-3-small': 'embedding', 'whisper-1': 'transcription', 'gpt-image-1': 'image',
    });
  });

  it('uses the baseURL the user set (openai-compatible, local servers)', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json({ data: [{ id: 'local-1' }] }));
    vi.stubGlobal('fetch', f);
    await listModels('openai-compatible', { baseURL: 'http://127.0.0.1:1234/v1/' }, { apiKey: 'k' });
    expect((f.mock.calls as any[][])[0][0]).toBe('http://127.0.0.1:1234/v1/models');
  });

  it('Anthropic, Google, Ollama and Cohere use their own documented endpoints and headers', async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) =>
      String(url).includes('anthropic') ? json({ data: [{ id: 'claude-x' }] })
      : String(url).includes('generativelanguage') ? json({ models: [{ name: 'models/gemini-x', supportedGenerationMethods: ['generateContent'] }, { name: 'models/aqa', supportedGenerationMethods: ['other'] }] })
      : String(url).includes('11434') ? json({ models: [{ name: 'llama3:8b' }] })
      : json({ models: [{ name: 'command-x' }] }));
    vi.stubGlobal('fetch', f);
    const a = await listModels('anthropic', {}, { apiKey: 'k' });
    expect((f.mock.calls as any[][])[0][1].headers).toMatchObject({ 'x-api-key': 'k', 'anthropic-version': '2023-06-01' });
    const g = await listModels('google', {}, { apiKey: 'gk' });
    expect((f.mock.calls as any[][])[1][1].headers).toMatchObject({ 'x-goog-api-key': 'gk' });
    const o = await listModels('ollama', {}, {});
    expect((f.mock.calls as any[][])[2][0]).toBe('http://localhost:11434/api/tags');
    const c = await listModels('cohere', {}, { apiKey: 'ck' });
    const ids = (r: typeof a) => (r.ok ? r.models.map((m) => m.id) : []);
    expect(ids(a)).toEqual(['claude-x']);
    expect(ids(g)).toEqual(['gemini-x']);
    expect(ids(o)).toEqual(['llama3:8b']);
    expect(ids(c)).toEqual(['command-x']);
  });

  it('reports a rejected key, and falls back to the package model ids when the list is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
    expect(await listModels('openai', {}, { apiKey: 'bad' })).toEqual({ ok: false, message: 'Key rejected' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const res = await listModels('openai', {}, { apiKey: 'k' });
    expect(res).toMatchObject({ ok: true, source: 'catalog' });
    // Providers with no list endpoint at all use the typings too.
    const mm = await listModels('minimax', {}, { apiKey: 'k' });
    expect(mm).toMatchObject({ ok: true, source: 'catalog' });
  });
});

describe('model classification', () => {
  it('sorts ids into kinds and prefers stable chat models', () => {
    expect(classifyModel('eleven_multilingual_v2')).toBe('speech');
    expect(classifyModel('flux-1.1-pro')).toBe('image');
    expect(classifyModel('nova-3')).toBe('transcription');
    expect(classifyModel('claude-sonnet-5-5')).toBe('language');
    const list = toModelInfos(['gpt-x-preview', 'gpt-x', 'dall-e-3']);
    expect(pickDefault(list, 'language')).toBe('gpt-x');
    expect(pickDefault(list, 'image')).toBe('dall-e-3');
    expect(pickDefault(list, 'speech')).toBeUndefined();
  });
});
