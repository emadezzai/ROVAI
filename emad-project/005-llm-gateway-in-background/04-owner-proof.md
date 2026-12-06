# 005-llm-gateway-in-background — Proof for the owner

Status: READY

## What you asked for

Route all AI calls (page suggestions, page translation, key testing, and diagnostics) through the extension's background service worker so UI screens never touch your API key or talk to the AI endpoint directly.

## What changed

- Sidecar page suggestions, page translation, and Options key testing/diagnostics now send typed messages to the background LLM gateway.
- UI and content scripts are blocked by ESLint from importing the Anthropic SDK or LLM client.
- Built UI bundles (`sidecar` and `options`) contain no `api.minimax.io` or `x-api-key` strings.

## See it yourself

![screen](./verification/01-ac01-suggest/screenshot.png)
![screen](./verification/02-ac02-translate/screenshot.png)
![screen](./verification/03-ac03-test-key/screenshot.png)

## The proof

### Records before and after

No database record was expected to change.

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-01' --reporte` | ❌ failed (exit 1) | verification/01-ac01-suggest/run.log |
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-01' --reporte` | ❌ failed (exit 1) | verification/01-ac01-suggest/run.log |
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-01' --reporte` | ❌ failed (exit 1) | verification/01-ac01-suggest/run.log |
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-01' --reporte` | ✅ passed (exit 0) | verification/01-ac01-suggest/run.log |
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-02' --reporte` | ✅ passed (exit 0) | verification/02-ac02-translate/run.log |
| `cd ROVAI && npx playwright test tests/integration/llm-gateway.test.ts -g 'AC-03' --reporte` | ✅ passed (exit 0) | verification/03-ac03-test-key/run.log |
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ✅ passed (exit 0) | verification/04-ac04-lint-boundary/run.log |
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ✅ passed (exit 0) | verification/04-ac04-lint-boundary/run.log |
| `cd ROVAI && npx vitest run tests/unit/bundle-llm-clean.test.ts` | ✅ passed (exit 0) | verification/05-ac05-bundle/run.log |
| `cd ROVAI && npx vitest run tests/unit/bundle-llm-clean.test.ts` | ✅ passed (exit 0) | verification/05-ac05-bundle/run.log |

## How to check it yourself

1. Open a web page, open the Sidecar, and see page-specific suggestion chips appear.
2. Open Settings → Model & AI and click **Test Connection** to see `Key works`.

## Security

ESLint `no-restricted-imports` enforces UI/content isolation; `bundle-llm-clean.test.ts` verified zero API endpoint/header strings in UI bundles.

## Not verified / risks

Live MiniMax cloud calls were not run (verified against the local deterministic Fake LLM server).
