import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChromeStorage } from '../helpers/mock-storage';
import { createPkcePair, signIn } from '../../src/background/llm/providers/oauth';
import { loadSecrets, publicState } from '../../src/background/llm/providers/store';
import { resetRegistryForTesting } from '../../src/background/llm/providers/registry';

const CALLBACK = 'https://abc123.chromiumapp.org/openrouter';

function sha256Base64Url(text: string): Promise<string> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then((d) => {
    let s = '';
    for (const b of new Uint8Array(d)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  });
}

describe('OpenRouter sign-in (official PKCE flow)', () => {
  let launch: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    const c = mockChromeStorage() as unknown as Record<string, unknown>;
    launch = vi.fn();
    c.identity = { launchWebAuthFlow: launch, getRedirectURL: (p: string) => `https://abc123.chromiumapp.org/${p}` };
    resetRegistryForTesting();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('creates an S256 challenge that matches its verifier', async () => {
    const { verifier, challenge } = await createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toBe(await sha256Base64Url(verifier));
    expect((await createPkcePair()).verifier).not.toBe(verifier);
  });

  it('sends the documented auth request, trades the code for a key and stores it as a secret', async () => {
    let authUrl = '';
    launch.mockImplementation(async ({ url }: { url: string }) => {
      authUrl = url;
      return `${CALLBACK}?code=the-code`;
    });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ key: 'sk-or-user-key-9999' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await signIn('openrouter');
    expect(res).toEqual({ ok: true, entryId: 'openrouter' });

    const url = new URL(authUrl);
    expect(url.origin + url.pathname).toBe('https://openrouter.ai/auth');
    expect(url.searchParams.get('callback_url')).toBe(CALLBACK);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.code).toBe('the-code');
    expect(url.searchParams.get('code_challenge')).toBe(await sha256Base64Url(body.code_verifier));

    expect((await loadSecrets()).openrouter.apiKey).toBe('sk-or-user-key-9999');
    const state = await publicState();
    expect(state.entries[0]).toMatchObject({ id: 'openrouter', auth: 'oauth' });
    expect(JSON.stringify(state)).not.toContain('sk-or-user-key');
  });

  it('reports a cancelled sign-in without storing anything', async () => {
    launch.mockRejectedValue(new Error('The user did not approve access.'));
    const res = await signIn('openrouter');
    expect(res).toEqual({ ok: false, message: 'The user did not approve access.' });
    expect((await publicState()).entries).toEqual([]);
  });

  it('rejects a redirect that did not come back to our callback or has no code', async () => {
    launch.mockResolvedValue('https://evil.example/openrouter?code=x');
    expect((await signIn('openrouter')).ok).toBe(false);
    launch.mockResolvedValue(`${CALLBACK}?error=access_denied`);
    expect((await signIn('openrouter')).ok).toBe(false);
  });

  it('surfaces exchange failures', async () => {
    launch.mockResolvedValue(`${CALLBACK}?code=c`);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
    expect(await signIn('openrouter')).toEqual({ ok: false, message: 'Sign-in failed (HTTP 403)' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect((await signIn('openrouter')).ok).toBe(false);
  });

  it('only offers sign-in for providers that publish one', async () => {
    expect(await signIn('anthropic')).toEqual({ ok: false, message: 'This provider has no official sign-in' });
  });
});
