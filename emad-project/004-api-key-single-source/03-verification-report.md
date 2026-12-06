# 004 api-key-single-source — Verification Report

## Verification Matrix

| AC | Required | Achieved | Status | Evidence | Notes |
|---|---|---|---|---|---|
| AC-01 | V3 | V3 | PASS | verification/01-ac01-restart/run.log; verification/01-ac01-restart/screenshot.png; verification/01-ac01-restart/playwright-report.json | Restart persistence + fake LLM `x-api-key` verified |
| AC-02 | V4 | V4 | PASS | verification/02-ac02-sync-clean/run.log | Legacy `sync.settings.apiKey` migrated to `local['llm.apiKey']` and removed from sync; `schemaVersion=2` |
| AC-03 | V4 | V4 | PASS | verification/03-ac03-migration/run.log | 7 unit cases (sync-plain, session-plain, session-cipher, local-cipher, bad-cipher, sync-wins, empty) x2 idempotent |
| AC-04 | V3 | V3 | PASS | verification/04-ac04-masked/run.log; verification/04-ac04-masked/screenshot.png; verification/04-ac04-masked/playwright-report.json | UI shows `••••x4y9`; IPC `SETTINGS_API_KEY_STATUS` returns last4 only |
| AC-05 | V2 | V2 | PASS | verification/05-ac05-single-reader/run.log | `api-key.test.ts` (4/4) + `api-key-single-reader.test.ts` (1/1) |
| AC-06 | V3 | V3 | PASS | verification/06-ac06-remove/run.log; verification/06-ac06-remove/screenshot.png; verification/06-ac06-remove/playwright-report.json | Remove clears local/session/sync; Sidecar displays API key required toast |

## Tests Added or Updated

| AC | Type | Test file | Action |
|---|---|---|---|
| AC-01 | unit | ROVAI/tests/unit/fake-llm.test.ts | created |
| AC-01 | e2e | ROVAI/tests/integration/api-key-store.test.ts | created |
| AC-02 | e2e | ROVAI/tests/integration/api-key-store.test.ts | created |
| AC-03 | unit | ROVAI/tests/unit/migrate-key.test.ts | created |
| AC-03 | unit | ROVAI/tests/unit/storage-schemas.test.ts | updated |
| AC-04 | unit | ROVAI/tests/unit/settings-api-key-handler.test.ts | created |
| AC-04 | unit | ROVAI/tests/unit/router.test.ts | updated |
| AC-04 | component | ROVAI/tests/unit/api-key-step.test.tsx | updated |
| AC-04 | e2e | ROVAI/tests/integration/api-key-store.test.ts | created |
| AC-05 | unit | ROVAI/tests/unit/api-key.test.ts | created |
| AC-05 | unit | ROVAI/tests/unit/api-key-single-reader.test.ts | created |
| AC-06 | e2e | ROVAI/tests/integration/api-key-store.test.ts | created |

## Visual Loop Feedback

- **Pass 1:** Inspected `verification/01-ac01-restart/screenshot.png`, `verification/04-ac04-masked/screenshot.png`, and `verification/06-ac06-remove/screenshot.png`.
  - `04-ac04-masked/screenshot.png`: Options Model & AI section cleanly renders `Key saved · ••••x4y9`, `Replace`, `Remove`, and local-only description.
  - `01-ac01-restart/screenshot.png`: Sidecar renders user prompt `Say hello` and streamed response `Hello from fake LLM after restart`.
  - `06-ac06-remove/screenshot.png`: Sidecar displays `مطلوب مفتاح API` toast when key is removed.
- No visual defects found; 1 pass sufficient.

## Guard & Audit Summary

- **Clean Code Guard:** No `TODO`/`FIXME`/silent catch/dead code introduced; `Diagnostics.tsx` updated to use `SETTINGS_API_KEY_STATUS` instead of reading `settings.apiKey`.
- **Ponytail Anti-Bloat:** Deleted `key-manager.ts`, `options.ts`, `shared/llm/storage.ts`, `key-manager.test.ts`.
- **Test Guard:** Behavioral assertions against real `chrome.storage` / fake-LLM SSE server; no tautological mocks.
- **Two-Axis Code Review:** Standards + Spec verified (`typecheck` exit 0, `vite build` exit 0, unit & E2E suites green).
- **Security Gate:** Verified via `tools/emad.py finish 004-api-key-single-source`.
- **Final Readiness Verdict:** `READY FOR REVIEW`
