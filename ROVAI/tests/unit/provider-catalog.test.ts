import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/shared/providers/catalog.generated';
import allow from '../../src/shared/providers/providers.allowlist.json';
import snapshot from '../fixtures/ai-sdk-npm-snapshot.json';

const catalogNpm = new Set(CATALOG.map((c) => c.npm));
const excludedNpm = new Set(allow.excluded.map((e) => e.npm));

describe('provider catalog coverage (AC-01)', () => {
  it('covers every @ai-sdk model provider or excludes it with a reason', () => {
    const missing = snapshot.modelProviders
      .map((p) => `@ai-sdk/${p}`)
      .filter((npm) => !catalogNpm.has(npm) && !excludedNpm.has(npm));
    expect(missing).toEqual([]);
  });

  it('every exclusion has a non-empty reason', () => {
    for (const e of allow.excluded) expect(e.reason.length).toBeGreaterThan(10);
  });

  it('every catalog provider has a factory, at least one kind and a docs URL', () => {
    for (const c of CATALOG) {
      expect(c.factory).toMatch(/^create[A-Z]/);
      expect(c.kinds.length).toBeGreaterThan(0);
      expect(c.docsUrl).toMatch(/^https:\/\/ai-sdk\.dev\//);
    }
  });

  it('exposes the documented settings of well-known providers', () => {
    const settings = (id: string) => CATALOG.find((c) => c.id === id)!.settings.map((s) => s.name);
    expect(settings('openai')).toEqual(expect.arrayContaining(['apiKey', 'baseURL', 'organization', 'project']));
    expect(settings('amazon-bedrock')).toEqual(expect.arrayContaining(['region', 'accessKeyId', 'secretAccessKey']));
    expect(settings('azure')).toEqual(expect.arrayContaining(['resourceName', 'apiVersion']));
    expect(settings('google-vertex')).toEqual(expect.arrayContaining(['project', 'location']));
  });

  it('marks secrets so the UI never renders them as plain text', () => {
    const openai = CATALOG.find((c) => c.id === 'openai')!;
    expect(openai.settings.find((s) => s.name === 'apiKey')?.secret).toBe(true);
    expect(openai.settings.find((s) => s.name === 'baseURL')?.secret).toBe(false);
  });

  it('detects capabilities from the real provider objects', () => {
    const kinds = (id: string) => CATALOG.find((c) => c.id === id)!.kinds;
    expect(kinds('openai')).toEqual(expect.arrayContaining(['language', 'image', 'speech', 'transcription']));
    expect(kinds('anthropic')).toEqual(['language']);
    expect(kinds('elevenlabs')).toEqual(expect.arrayContaining(['speech', 'transcription']));
    expect(kinds('anthropic')).not.toContain('image');
  });
});
