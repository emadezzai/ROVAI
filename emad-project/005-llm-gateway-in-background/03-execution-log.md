# 005 llm-gateway-in-background — Execution Log

## Requirement Traceability Matrix

| AC | User Action | UI / State | API / IPC | Validation / Auth | Service / Domain | DB / Storage | Result / Feedback | Test Seam | Principles Applied | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 | Open sidecar on page | `usePageContext.ts` -> `EmptyState.tsx` | `LLM_SUGGEST_PAGE` | `SuggestPayloadSchema` (max 20k text) | `background/llm/gateway.ts` `suggestPage` | `getLLMConfig()` | Suggestion chips render from SW call | `llm-gateway.test.ts` | boundary-discipline, prove-it-works | DONE |
| AC-02 | Translate page / cancel | `Header.tsx` | `LLM_TRANSLATE_PAGE`, `LLM_TRANSLATE_CANCEL` | `TranslatePayloadSchema` (`tabId` int) | `translatePage(tabId, signal)` | `getLLMConfig()` | DOM replaced + `dir="rtl"` | `llm-gateway.test.ts` | minimize-reader-load, outcome-oriented-execution | DONE |
| AC-03 | Click Test Connection in Options | `Model.tsx`, `Diagnostics.tsx` | `LLM_TEST_KEY`, `LLM_DIAGNOSTICS` | `TestKeyPayloadSchema` (key not persisted) | `testKey()`, `diagnostics()` | `getLLMConfig()` | "Key works" / "Key rejected" | `llm-gateway.test.ts` | boundary-discipline, test-behavior-not-implementation | DONE |
| AC-04 | Run ESLint on UI importing SDK | — | — | `no-restricted-imports` error | `.eslintrc.cjs` overrides | — | Lint fails on direct SDK/client import | `lint-boundaries.test.ts` | encode-lessons-in-structure | DONE |
| AC-05 | Build MV3 bundle | — | — | Vite build | `sidecar` + `options` chunks | — | Zero `api.minimax.io` / `x-api-key` in UI chunks | `bundle-llm-clean.test.ts` | subtract-before-you-add | DONE |

## Task Card Execution State

- [x] T-01 Gateway skeleton + `LLM_SUGGEST_PAGE` tracer bullet (`DONE`)
- [x] T-02 Translate via gateway (`DONE`)
- [x] T-03 Options key test + diagnostics (`DONE`)
- [x] T-04 Lint boundary + bundle check (`DONE`)
- [x] T-05 Quality gate & pre-push (`DONE`)

## Ponytail Anti-Bloat Log

- Deleted `ROVAI/src/sidecar/lib/llmSuggestions.ts` (-79 lines) and `ROVAI/src/sidecar/lib/pageTranslate.ts` (-190 lines).
- Sidecar bundle size dropped from `163.38 kB` (`52.70 kB` gzip) to `157.94 kB` (`50.35 kB` gzip).
- Removed temporary sidecar allowlist from `ROVAI/tests/unit/api-key-single-reader.test.ts`.
- Shortcut markers: none (`ponytail:` count = 0).
