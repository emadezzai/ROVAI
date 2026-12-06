# 004 api-key-single-source — Execution Log

## Requirement Traceability Matrix

| AC | User Action | UI / State | API / IPC | Validation / Auth | Service / Domain | DB / Storage | Result / Feedback | Test Seam | Principles Applied | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 | Save key in Options, restart browser, ask in Sidecar | `Model.tsx` -> `useSession.ts` | `SETTINGS_API_KEY_SET`, `CHAT_SEND` | zod min 10 / max 500, no whitespace | `background/llm/api-key.ts`, `config.ts` | `chrome.storage.local['llm.apiKey']` | Sidecar streams fake LLM answer | `api-key-store.test.ts` | foundational-thinking, prove-it-works | DONE |
| AC-02 | Boot SW with legacy `sync.settings.apiKey` | SW boot | — | `schemaVersion < 2` guard | `background/llm/migrate-key.ts` | `sync.settings.apiKey` deleted, `local['llm.apiKey']` set | Silent migration on boot | `api-key-store.test.ts` | make-operations-idempotent, fix-root-causes | DONE |
| AC-03 | Run migration twice across 5 legacy layouts | SW boot | — | Decrypt with legacy seed or reject ciphertext | `migrateApiKeyV2()` | `local['llm.apiKey']`, `schemaVersion=2` | Idempotent, ciphertext rejected | `migrate-key.test.ts` | boundary-discipline, test-behavior-not-implementation | DONE |
| AC-04 | Open Options -> Model & AI | `Model.tsx` | `SETTINGS_API_KEY_STATUS` | Returns `{configured, last4}` only | `apiKeyStatus()` | `chrome.storage.local` | Displays `Key saved · ••••last4` | `api-key-store.test.ts`, `settings-api-key-handler.test.ts` | boundary-discipline, minimize-reader-load | DONE |
| AC-05 | Scan `ROVAI/src/` | — | — | — | `background/llm/*` | — | Single reader enforced | `api-key-single-reader.test.ts` | migrate-callers-then-delete-legacy-apis, subtract-before-you-add | DONE |
| AC-06 | Click Remove in Options, ask in Sidecar | `Model.tsx` -> `useSession.ts` | `SETTINGS_API_KEY_CLEAR` | — | `clearApiKey()` | Clears local, session, sync | Shows "No key yet" & "API key required" toast | `api-key-store.test.ts` | experience-first, prove-it-works | DONE |

## Task Card Execution State

- [x] T-01 Fake LLM server + e2e storage helper (`DONE`)
- [x] T-02 `api-key.ts` + `config.ts` modules (`DONE`)
- [x] T-03 Migration v2 wired into SW boot (`DONE`)
- [x] T-04 IPC handlers + UI rewiring (`DONE`)
- [x] T-05 Switch all callers, delete legacy (`DONE`)
- [x] T-06 E2E proofs (`DONE`)
- [x] T-07 Quality gate & pre-push (`DONE`)

## Ponytail Anti-Bloat Log

- Deleted `ROVAI/src/background/key-manager.ts` (-106 lines), `ROVAI/src/options/options.ts` (-41 lines dead file), `ROVAI/src/shared/llm/storage.ts` (-120 lines), `ROVAI/tests/unit/key-manager.test.ts`.
- Replaced 4-way fallback lookup + fake AES-GCM key theatre with plain 4-function `api-key.ts` + `config.ts`.
- Shortcut markers: none (`ponytail:` count = 0).
