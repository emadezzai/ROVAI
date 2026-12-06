# AC-07 interrogation — OpenRouter sign-in (oauth.ts)

Same independent security review as AC-02 covered oauth.ts: S256 challenge from a 48-byte verifier; `launchWebAuthFlow` result must start with this extension's own chromiumapp.org callback and carry a code; the exchange URL is fixed HTTPS; an injected code is useless without the verifier. Two notes, no exploit found: no `state` parameter (OpenRouter's documented flow has none) and the callback check had no delimiter. One hardening applied: `OAUTH_PROVIDERS` lookup now uses hasOwnProperty (a name like "constructor" no longer passes the first check).

Scope: OpenRouter only. OpenAI "Sign in with ChatGPT" and Hugging Face need an owner-registered client id and are a follow-up (decision D-10).
