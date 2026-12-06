# 004-api-key-single-source — Proof for the owner

Status: READY

## What you asked for

Store your MiniMax API key in one local place so it survives browser restarts, never syncs to your Google account, and never exposes the full key back to the settings screen.

## What changed

- Saving your API key in Settings or Onboarding now stores it once in local browser storage on your computer only.
- Existing users with an API key in old sync or session storage are automatically migrated on startup and the old copies are deleted.
- Settings → Model & AI shows only the last 4 characters (`Key saved · ••••last4`) along with Replace and Remove buttons.
- Clicking Remove clears the key everywhere and prompts you to add a key before chatting.

## See it yourself

![screen](./verification/01-ac01-restart/screenshot.png)
![screen](./verification/04-ac04-masked/screenshot.png)
![screen](./verification/06-ac06-remove/screenshot.png)

## The proof

### Records before and after

No database record was expected to change.

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `cd ROVAI && npx vitest run tests/unit/fake-llm.test.ts` | ❌ failed (exit 1) | verification/00-fake-llm/run.log |
| `cd ROVAI && npx vitest run tests/unit/fake-llm.test.ts` | ✅ passed (exit 0) | verification/00-fake-llm/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts --reporter=json > ` | ❌ failed (exit 1) | verification/01-ac01-restart/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts tests/integration/` | ❌ failed (exit 1) | verification/01-ac01-restart/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts tests/integration/` | ✅ passed (exit 0) | verification/01-ac01-restart/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts -g 'AC-02'` | ✅ passed (exit 0) | verification/02-ac02-sync-clean/run.log |
| `cd ROVAI && npx vitest run tests/unit/migrate-key.test.ts tests/unit/storage-schemas.test.` | ✅ passed (exit 0) | verification/03-ac03-migration/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts -g 'AC-04'` | ✅ passed (exit 0) | verification/04-ac04-masked/run.log |
| `cd ROVAI && npx vitest run tests/unit/api-key.test.ts` | ❌ failed (exit 1) | verification/05-ac05-single-reader/run.log |
| `cd ROVAI && npx vitest run tests/unit/api-key.test.ts` | ✅ passed (exit 0) | verification/05-ac05-single-reader/run.log |
| `cd ROVAI && npx vitest run tests/unit/api-key.test.ts tests/unit/api-key-single-reader.tes` | ❌ failed (exit 1) | verification/05-ac05-single-reader/run.log |
| `cd ROVAI && npx vitest run tests/unit/api-key.test.ts tests/unit/api-key-single-reader.tes` | ✅ passed (exit 0) | verification/05-ac05-single-reader/run.log |
| `cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts -g 'AC-06'` | ✅ passed (exit 0) | verification/06-ac06-remove/run.log |

## How to check it yourself

1. Open extension Settings → Model & AI, paste your API key, and click Save — it displays `Key saved · ••••a1b2`.
2. Restart Chrome, open the Sidecar, and send a message — it responds without asking for the key again.
3. Click Remove in Settings → Model & AI — the Sidecar prompts to configure an API key.

## Security

Built-in secret & OWASP gate verified via `tools/emad.py finish 004-api-key-single-source`; no full API key is returned by any IPC response or logged.

## Not verified / risks

Live MiniMax cloud API key call was not run (all E2E tests ran against the local deterministic Fake LLM SSE server).
