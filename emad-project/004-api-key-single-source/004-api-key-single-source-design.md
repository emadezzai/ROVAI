# 004 api-key-single-source — feature design

- Feature ID: 004 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Stack: nextjs-react profile (React 18 + Vite MV3 extension)
- Decisions: `01-interview-decisions.md`
- UI impact: YES (Options → Model, Onboarding → API key show masked status)
- Reverse required: NO

## 1. Current Baseline (verified)
- Plaintext in sync: `settings.apiKey` schema `ROVAI/src/shared/storage/schemas.ts:56`, written by `ROVAI/src/options/sections/Model.tsx:25` via `updateSettings` → `chrome.storage.sync` (`ROVAI/src/shared/storage/settings.ts:30`).
- Fake crypto: `ROVAI/src/background/key-manager.ts:5` seed `'rovai-auth-key-v1'`; prefers `storage.session` (lost on restart) `:17-22`.
- Same key name, two formats: `setLLMConfig` writes plaintext `llm.apiKey` after `keyManager` wrote ciphertext to the same key (`ROVAI/src/shared/llm/storage.ts:85-104`) → later decrypt fails → raw fallback `:46-56`.
- 4-step lookup `ROVAI/src/shared/llm/storage.ts:17-75`; direct bypasses: `ROVAI/src/background/tools/perplexify-page.ts:151`, `ROVAI/src/background/scheduled-tasks.ts:130`, `ROVAI/src/background/agent/resume.ts:39`.
- UI writes: `ROVAI/src/onboarding/steps/ApiKey.tsx:18`, `ROVAI/src/options/sections/Model.tsx:25-27`. Presence check reads 3 stores: `ROVAI/src/sidecar/hooks/useSession.ts:3-30`.
- Dead file: `ROVAI/src/options/options.ts` (not loaded by `options.html`).
- Preserve: existing users keep working without re-entry. Avoid: logging the key. Risk: migration reads a ciphertext and stores it as key.

Dependencies: none upstream. Downstream: 005 (gateway), 007 (IPC trust), 008 (layer boundaries).

## 2. Scope
In: one store, one reader, IPC set/clear/status, migration, delete `KeyManager` + `options.ts`.
Out (YAGNI): password-protected key, multiple providers, cross-device sync.

## 3. Target shape
```mermaid
flowchart LR
  O[Options / Onboarding] -- "SETTINGS_SET_API_KEY / CLEAR / STATUS (IPC)" --> SW
  SW["background/llm/api-key.ts\ngetApiKey() setApiKey() clearApiKey() status()"] --> L[(chrome.storage.local\nllm.apiKey)]
  C[chat / agent / voice / news / tools / resume / scheduled] --> SW
```
- `status()` returns `{ configured: boolean, last4: string | null }`.
- `getLLMConfig()` becomes: key from `getApiKey()`, model/baseUrl from settings. No other source.

## 4. UI journeys & states
Journey: Options → Model → paste key → Save → status line "Key saved · ••••a1b2" → Remove button clears.

| State | Trigger | Visible UI | Actions | Side effect | Recovery |
|---|---|---|---|---|---|
| Loading | open page | skeleton status line | none | IPC STATUS | retry on error |
| Empty | no key | "No key yet" + input | Save | — | — |
| Configured | key exists | "Key saved · ••••last4" + Replace/Remove | Replace, Remove | — | — |
| Saving | Save click | button busy, input disabled | none | IPC SET | — |
| Validation error | <10 chars / whitespace | inline error under input | edit | none | fix input |
| Failure | IPC/storage error | inline error "Couldn't save, try again" | retry | none | retry |
| Permission | n/a (local extension) | — | — | — | — |
| Keyboard | Tab/Enter | focus ring, Enter submits, error announced `aria-live` | — | — | — |

## 5. Rules & invariants
- R1: Only `background/llm/api-key.ts` reads `llm.apiKey` (D-06).
- R2: After migration, no `apiKey` in `chrome.storage.sync.settings`; `SettingsSchema` drops the field (D-02).
- R3: Migration v1→v2 (`ROVAI/src/shared/storage/migrations.ts`): first non-empty of [sync `settings.apiKey`, session plaintext `llm.apiKey`, session ciphertext decrypted with old seed]; accept only values that don't look like ciphertext (decrypt succeeds or no base64 IV prefix); write local; delete from sync and session. Idempotent (D-05).
- R4: Key never logged; Diagnostics already redacts (`Diagnostics.tsx:159`) — keep.
- R5: Tests set the key through `setApiKey`, not `process.env` (D-07).

## 6. Acceptance Criteria
AC-01: Key survives restart — Given a saved key, When Chrome restarts (new persistent context), Then a chat ask succeeds without re-entry. [R2 · V3 · Playwright persistent profile]
AC-02: No key in sync — Given a user with `settings.apiKey` in sync, When the SW boots, Then `chrome.storage.sync` has no apiKey and `chrome.storage.local.llm.apiKey` equals the old value. [R3 · V4 · storage readback before/after]
AC-03: Migration idempotent & ciphertext-safe — Given each legacy layout (sync plain, session plain, session cipher), When migration runs twice, Then local key equals the real plaintext key exactly once. [R3 · V4 · unit table test]
AC-04: Masked status only — Given a saved key, When Options opens, Then UI shows only last 4 chars and no IPC response contains the full key. [R2 · V3 · screenshot + IPC test]
AC-05: Single reader — Given the codebase, When lint/grep runs, Then no file except `background/llm/api-key.ts` references `llm.apiKey`, `keyManager`, or `settings.apiKey`. [R1 · V2 · test]
AC-06: Remove clears everything — Given a saved key, When user clicks Remove, Then local, session, and sync hold no key and chat shows the "configure key" message. [R2 · V3]

## 7. Non-functional
- Latency: `getApiKey()` ≤5 ms (cached in SW memory, invalidated on `storage.onChanged`). [ASSUMPTION]
- Privacy: key on local disk only; documented in Options help text.

## 8. Owner Summary
You'll enter the key once and it stays after closing Chrome. It stops being copied to your Google account. The fake "encryption" goes away; we say plainly the key is stored on this computer. Settings shows only the last 4 characters. Existing users keep working with no action. Proof: screenshot of Settings + before/after storage dump.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01 | §3 | AC-01 | R2 | V3 |
| D-02 | §5 R2 | AC-02 | R3 | V4 |
| D-05 | §5 R3 | AC-03 | R3 | V4 |
| D-06 | §4 | AC-04 | R2 | V3 |
| D-03, D-07 | §5 | AC-05 | R1 | V2 |
| D-01 | §4 | AC-06 | R2 | V3 |
