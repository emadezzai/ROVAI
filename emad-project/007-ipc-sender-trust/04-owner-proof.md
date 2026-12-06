# 007-ipc-sender-trust — Proof for the owner

Status: READY

## What you asked for

Restrict what web page content scripts can ask the extension background to do, prevent pages from forging button clicks or injecting API keys, and shrink the manifest surface.

## What changed

- Content scripts on web pages can only send an explicit allowlist of page-related messages with validated payloads; privileged settings, agent, and LLM messages are rejected.
- Background port connections from non-extension pages are disconnected immediately.
- `START_AGENT` and `SPAWN_SUBAGENT` ignore any `apiKey` in the message payload and use the locally stored key.
- Injected study buttons ignore synthetic `.click()` events, and the Sidecar ignores forged stream events from web tabs.
- Removed `externally_connectable` and narrowed `web_accessible_resources` to `src/overlay/*` and `src/inline/*`.

## See it yourself

No screenshot (no screen changed) — say why in one sentence.

## The proof

### Records before and after

No database record was expected to change.

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `cd ROVAI && npx playwright test tests/integration/ipc-trust.test.ts -g 'AC-01' --reporter=` | ❌ failed (exit 1) | verification/01-ac01-forbidden/run.log |
| `cd ROVAI && npx playwright test tests/integration/ipc-trust.test.ts -g 'AC-01' --reporter=` | ✅ passed (exit 0) | verification/01-ac01-forbidden/run.log |
| `cd ROVAI && npx playwright test tests/integration/ipc-trust.test.ts -g 'AC-02' tests/integ` | ✅ passed (exit 0) | verification/02-ac02-flows/run.log |
| `cd ROVAI && npx vitest run tests/unit/ipc-trust.test.ts` | ✅ passed (exit 0) | verification/03-ac03-payload/run.log |
| `cd ROVAI && npx vitest run tests/unit/sw-sender.test.ts` | ✅ passed (exit 0) | verification/04-ac04-sidecar-tab/run.log |
| `cd ROVAI && npx vitest run tests/unit/agent-handler-key.test.ts` | ✅ passed (exit 0) | verification/05-ac05-no-key-injection/run.log |
| `cd ROVAI && npx vitest run tests/unit/manifest.test.ts && npx playwright test tests/integr` | ❌ failed (exit 1) | verification/06-ac06-manifest/run.log |
| `cd ROVAI && npx vitest run tests/unit/manifest.test.ts && npx playwright test tests/integr` | ❌ failed (exit 1) | verification/06-ac06-manifest/run.log |
| `cd ROVAI && npx vitest run tests/unit/manifest.test.ts && npx playwright test tests/integr` | ❌ failed (exit 1) | verification/06-ac06-manifest/run.log |
| `cd ROVAI && npx vitest run tests/unit/manifest.test.ts && npx playwright test tests/integr` | ❌ failed (exit 1) | verification/06-ac06-manifest/run.log |
| `cd ROVAI && npx vitest run tests/unit/manifest.test.ts && npx playwright test tests/integr` | ✅ passed (exit 0) | verification/06-ac06-manifest/run.log |

## How to check it yourself

1. Open any web page and use inline ask, text selection, or the overlay Pause button — all continue working normally.
2. Inspect `ROVAI/src/manifest.json` — `externally_connectable` is absent and `web_accessible_resources` only exposes `src/overlay/*` and `src/inline/*`.

## Security

Verified via `ipc-trust.test.ts` (isolated-world `SETTINGS_API_KEY_SET` returns `forbidden`), `sw-sender.test.ts`, and `agent-handler-key.test.ts`.

## Not verified / risks

Live YouTube/LinkedIn authenticated pages were not tested (verified on local fixture pages).
