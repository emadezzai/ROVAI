# AC-02 / AC-08 interrogation — secrets, wrong-host keys, provider settings

Reviewer: independent read-only security-reviewer agent (not the author), attack brief: secret exfiltration and wrong-host key leaks over store, registry, resolver, test-entry, oauth, media, minimax-speech, handlers, IPC trust, UI form.

Finding (1, confidence >80%): a stored key was not bound to its endpoint. Changing provider/baseURL/headers on a saved entry kept the old key (it would be sent to the new host), `secrets` was an open record so a smuggled `baseURL` "secret" overrode the visible setting, and the form allowed saving a changed baseURL without re-entering the key.

Fixed at head (store.ts, registry.ts, ProviderForm.tsx) and proven by tests:
- `tests/unit/provider-slots.test.ts` "drops the stored key when the endpoint changes…" (red before the fix by construction: the old code merged the old secrets back)
- `tests/unit/provider-slots.test.ts` "ignores secrets that are not the provider's own secret fields (no smuggled baseURL)"
- `tests/unit/provider-registry.test.ts` "never sends one provider's key to another provider's host"

Checked and clean: content scripts and pages cannot reach PROVIDERS_* (extension-only sender gate, not in CONTENT_ALLOWLIST); no message payload reaches the explicit-credential seam; publicState only exposes configured flag + last four; handlers log message types only; prototype pollution blocked by the entry-id regex and the setting-value schema; OAuth redirect is only accepted on this extension's own callback, PKCE verifier never leaves the background.
