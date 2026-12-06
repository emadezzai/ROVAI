# 005 llm-gateway-in-background — Task Cards

Read first: spine, `02-architecture.md`. Requires 004 merged. `python3 tools/emad.py enter action 005-llm-gateway-in-background`.

- [x] T-01 Gateway skeleton + `LLM_SUGGEST_PAGE` tracer bullet; depends on: 004; references: D-01, AC-01.
  - Implementation: add `llm` category + 5 types in `ROVAI/src/shared/ipc/types.ts`; add `llm` handler in `ROVAI/src/background/ipc-router.ts` map; new `ROVAI/src/background/handlers/llm.ts` + `ROVAI/src/background/llm/gateway.ts` with `suggestPage` (move prompt/parse from `ROVAI/src/sidecar/lib/llmSuggestions.ts`) and `toGatewayError`. Rewire `ROVAI/src/sidecar/hooks/usePageContext.ts:70`. Delete `llmSuggestions.ts`.
  - Test: create `ROVAI/tests/unit/llm-gateway.test.ts` (suggest parse, error mapping 401→auth, 429→rate, TypeError→network, no key→no-key; zod rejects 30k text). Update `ROVAI/tests/unit/router.test.ts` (llm types categorized). Create e2e `ROVAI/tests/integration/llm-gateway.test.ts` (suggest case).
  - Verify: V3.
  - Evidence: `verification/01-ac01-suggest/`.

- [x] T-02 Translate via gateway; depends on: T-01; references: D-01, AC-02.
  - Implementation: move `translatePageText` flow from `ROVAI/src/sidecar/lib/pageTranslate.ts:120+` to `gateway.translatePage(tabId, signal)`; handler keeps `Map<tabId, AbortController>` for `LLM_TRANSLATE_CANCEL`. Rewire `ROVAI/src/sidecar/components/Header.tsx:4,86` (abort → send CANCEL). Delete `pageTranslate.ts` (move reusable pure helpers to `ROVAI/src/shared/translate.ts` if still referenced).
  - Test: unit batch/cancel in `llm-gateway.test.ts`; e2e translate on `ROVAI/tests/fixtures/pages/basic.html`.
  - Verify: V3. Evidence: `verification/02-ac02-translate/`.

- [x] T-03 Options key test + diagnostics; depends on: T-01; references: D-02, D-04, AC-03.
  - Implementation: replace fetch in `ROVAI/src/options/sections/Model.tsx` `handleTestConnection` (~`:40-75`) with `LLM_TEST_KEY` (send typed key if user typed one, else omit); replace fetch blocks in `ROVAI/src/options/sections/Diagnostics.tsx` (~`:69-95`) with `LLM_DIAGNOSTICS`. Gateway uses `getLLMConfig().baseUrl` (not hard-coded `api.minimax.io`) so the fake LLM works.
  - Test: unit (response has no key); e2e valid/invalid key screenshots.
  - Verify: V3. Evidence: `verification/03-ac03-test-key/`.

- [x] T-04 Lint boundary + bundle check; depends on: T-01..T-03; references: D-03, AC-04, AC-05.
  - Implementation: `ROVAI/.eslintrc.cjs` `overrides` for `src/{sidecar,ntp,options,onboarding,overlay,inline,pdf,content,voice,export}/**`: `no-restricted-imports` error with paths `@anthropic-ai/sdk` and patterns `**/shared/llm/client`, `**/shared/llm/stream`. Remove 004's temporary sidecar allowlist from `ROVAI/tests/unit/api-key-single-reader.test.ts`.
  - Test: create `ROVAI/tests/unit/lint-boundaries.test.ts` using `new ESLint({ cwd })`.`lintText(code, { filePath: 'src/sidecar/x.ts' })` → expect rule id; extend `ROVAI/tests/unit/build.test.ts` (or `tests/integration/bundle-size.test.ts`) for the `api.minimax.io` scan.
  - Verify: V2. Evidence: `verification/04-ac04-lint-boundary/`, `verification/05-ac05-bundle/`.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full emad-03-action chain (clean-code-guard, ponytail, test-guard, `evidence.py verify --fresh`, live-testing, code-review, review, `tools/security_gate.py`, `tools/emad.py finish 005-llm-gateway-in-background` READY, `04-owner-proof.md`). No push without "Okay, push".
