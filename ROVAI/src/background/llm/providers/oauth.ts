import { saveEntry } from './store';
import type { ProviderEntry } from '../../../shared/providers/types';
import { OAUTH_PROVIDERS } from '../../../shared/providers/oauth-providers';

// OpenRouter's documented PKCE flow (https://openrouter.ai/docs/use-cases/oauth-pkce): send the user
// to /auth with a code challenge, get a `code` back on our callback, trade it for a user-controlled key.
const OPENROUTER_AUTH = 'https://openrouter.ai/auth';
const OPENROUTER_EXCHANGE = 'https://openrouter.ai/api/v1/auth/keys';

function base64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)) };
}

export type SignInResult = { ok: true; entryId: string } | { ok: false; message: string };

/** Runs the sign-in for a provider and stores the resulting key like any other secret. */
export async function signIn(providerId: string, entryId?: string): Promise<SignInResult> {
  if (!Object.prototype.hasOwnProperty.call(OAUTH_PROVIDERS, providerId)) return { ok: false, message: 'This provider has no official sign-in' };
  if (typeof chrome === 'undefined' || !chrome.identity?.launchWebAuthFlow) {
    return { ok: false, message: 'Sign-in is not available in this browser' };
  }

  const { verifier, challenge } = await createPkcePair();
  const callback = chrome.identity.getRedirectURL('openrouter');
  const authUrl = `${OPENROUTER_AUTH}?${new URLSearchParams({ callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256' })}`;

  let redirect: string | undefined;
  try {
    redirect = await chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true });
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Sign-in was cancelled' };
  }
  const code = redirect ? new URL(redirect).searchParams.get('code') : null;
  if (!redirect || !redirect.startsWith(callback) || !code) return { ok: false, message: 'Sign-in did not return a code' };

  let key: string | undefined;
  try {
    const res = await fetch(OPENROUTER_EXCHANGE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
    if (!res.ok) return { ok: false, message: `Sign-in failed (HTTP ${res.status})` };
    key = ((await res.json()) as { key?: string }).key;
  } catch {
    return { ok: false, message: "Can't reach the sign-in service" };
  }
  if (!key) return { ok: false, message: 'Sign-in did not return a key' };

  const id = entryId ?? providerId;
  const entry: Omit<ProviderEntry, 'status'> = { id, provider: providerId, settings: {}, auth: 'oauth' };
  const saved = await saveEntry({ ...entry, status: 'ready' }, { apiKey: key });
  return saved.ok ? { ok: true, entryId: id } : { ok: false, message: saved.message };
}
