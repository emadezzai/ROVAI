/**
 * Providers that publish an official "sign in" flow for third-party apps (D-09). Only these get a
 * sign-in button; every provider keeps the API-key path. Subscription logins that need a
 * registered client id (OpenAI "Sign in with ChatGPT", Hugging Face) are added here once registered.
 */
export interface OAuthProviderInfo {
  label: string;
  /** What the sign-in hands back, shown to the user. */
  grants: string;
}

export const OAUTH_PROVIDERS: Record<string, OAuthProviderInfo> = {
  openrouter: { label: 'OpenRouter', grants: 'a personal OpenRouter API key created for ROVAI' },
};
