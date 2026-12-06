import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { mockChromeStorage } from '../helpers/mock-storage';
import { CATALOG } from '../../src/shared/providers/catalog.generated';
import { buildProvider, getRegistry, resetRegistryForTesting } from '../../src/background/llm/providers/registry';
import { saveEntry } from '../../src/background/llm/providers/store';
import type { ProviderEntry } from '../../src/shared/providers/types';

// Settings a user must give in addition to the key, named exactly as in each package's typings.
const REQUIRED: Record<string, Record<string, string>> = {
  'openai-compatible': { baseURL: 'https://compat.example/v1' },
  'open-responses': { url: 'https://responses.example/v1/responses' },
  'neon-ai-gateway': { baseURL: 'https://neon.example/v1' },
  azure: { resourceName: 'my-resource' },
  'cloudflare-workers-ai': { accountId: 'acct' },
  'amazon-bedrock': { region: 'us-east-1' },
  'google-vertex': { project: 'p', location: 'us-central1' },
  ollama: { baseURL: 'http://localhost:11434/api' },
};

// Documented endpoints and auth headers (provider docs on ai-sdk.dev).
const DOCUMENTED: Record<string, { host: string; header?: [string, string] }> = {
  openai: { host: 'api.openai.com', header: ['authorization', 'Bearer sk-test'] },
  anthropic: { host: 'api.anthropic.com', header: ['x-api-key', 'sk-test'] },
  google: { host: 'generativelanguage.googleapis.com', header: ['x-goog-api-key', 'sk-test'] },
  deepseek: { host: 'api.deepseek.com', header: ['authorization', 'Bearer sk-test'] },
  groq: { host: 'api.groq.com', header: ['authorization', 'Bearer sk-test'] },
  mistral: { host: 'api.mistral.ai', header: ['authorization', 'Bearer sk-test'] },
  xai: { host: 'api.x.ai', header: ['authorization', 'Bearer sk-test'] },
  openrouter: { host: 'openrouter.ai', header: ['authorization', 'Bearer sk-test'] },
  togetherai: { host: 'api.together.xyz', header: ['authorization', 'Bearer sk-test'] },
  fireworks: { host: 'api.fireworks.ai', header: ['authorization', 'Bearer sk-test'] },
  cerebras: { host: 'api.cerebras.ai', header: ['authorization', 'Bearer sk-test'] },
  perplexity: { host: 'api.perplexity.ai', header: ['authorization', 'Bearer sk-test'] },
  'openai-compatible': { host: 'compat.example', header: ['authorization', 'Bearer sk-test'] },
};

function entryFor(id: string): ProviderEntry {
  return { id, provider: id, settings: { ...(REQUIRED[id] ?? {}) }, auth: 'apiKey', status: 'draft' };
}

describe('provider registry (AC-02 docs fidelity)', () => {
  let requests: { url: URL; headers: Headers }[] = [];

  beforeEach(() => {
    mockChromeStorage();
    resetRegistryForTesting();
    requests = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({ url: new URL(String(input instanceof Request ? input.url : input)), headers: new Headers(init?.headers) });
        return new Response('{}', { status: 400, headers: { 'content-type': 'application/json' } });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('builds every catalog provider through its own factory without throwing', () => {
    for (const c of CATALOG) {
      const secrets: Record<string, string> = c.settings.some((s) => s.secret && s.name === 'apiKey') ? { apiKey: 'sk-test' } : {};
      const p = buildProvider(entryFor(c.id), secrets, c);
      expect(typeof p.languageModel, c.id).toBe('function');
    }
  });

  it('exposes a model for each kind the catalog claims, and refuses the others', () => {
    for (const c of CATALOG) {
      const p = buildProvider(entryFor(c.id), { apiKey: 'sk-test' }, c);
      const model = (kind: string) => (p[`${kind}Model`] as (id: string) => unknown)('probe-model');
      for (const kind of ['language', 'image', 'speech', 'transcription'] as const) {
        const claimed = c.kinds.includes(kind);
        let ok = true;
        try { model(kind); } catch { ok = false; }
        if (claimed) expect(ok, `${c.id} should build a ${kind} model`).toBe(true);
        else expect(ok, `${c.id} must not build a ${kind} model`).toBe(false);
      }
    }
  });

  it.each(Object.entries(DOCUMENTED))('%s calls its documented host with the documented auth header', async (id, doc) => {
    const c = CATALOG.find((x) => x.id === id)!;
    const p = buildProvider(entryFor(id), { apiKey: 'sk-test' }, c);
    const model = (p.languageModel as (m: string) => never)(c.knownModels.language?.[0] ?? 'some-model');
    await generateText({ model, prompt: 'hi', maxRetries: 0 }).catch(() => undefined);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests[0].url.host).toContain(doc.host);
    if (doc.header) expect(requests[0].headers.get(doc.header[0])).toBe(doc.header[1]);
  });

  it('sends a user-supplied baseURL setting to that host (documented override)', async () => {
    const entry: ProviderEntry = { ...entryFor('openai'), settings: { baseURL: 'https://proxy.example/v1' } };
    const p = buildProvider(entry, { apiKey: 'sk-test' });
    await generateText({ model: (p.languageModel as (m: string) => never)('gpt-x'), prompt: 'hi', maxRetries: 0 }).catch(() => undefined);
    expect(requests[0].url.host).toBe('proxy.example');
  });

  it('never sends one provider\'s key to another provider\'s host (AC-08)', async () => {
    await saveEntry(entryFor('openai'), { apiKey: 'sk-OPENAI-SECRET' });
    await saveEntry(entryFor('anthropic'), { apiKey: 'sk-ANTHROPIC-SECRET' });
    const registry = await getRegistry();
    await generateText({ model: registry.languageModel('anthropic:claude-x' as never), prompt: 'hi', maxRetries: 0 }).catch(() => undefined);
    for (const r of requests) {
      expect(r.url.host).toBe('api.anthropic.com');
      expect([...r.headers.values()].join(' ')).not.toContain('OPENAI-SECRET');
    }
  });

  it('keeps working entries when another entry is broken', async () => {
    await saveEntry(entryFor('openai'), { apiKey: 'sk-test' });
    const chrome = (globalThis as unknown as { chrome: { storage: { local: { _raw: Map<string, unknown> } } } }).chrome;
    const raw = chrome.storage.local._raw.get('providers.v1') as { entries: unknown[] };
    raw.entries.push({ id: 'broken', provider: 'does-not-exist', settings: {}, auth: 'apiKey', status: 'draft' });
    resetRegistryForTesting();
    const registry = await getRegistry();
    expect(() => registry.languageModel('openai:gpt-x' as never)).not.toThrow();
  });
});
