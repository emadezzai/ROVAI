# 005 llm-gateway-in-background — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — Playwright temp profiles + fake LLM (spine AD-06)
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | E2E sidecar on fixture page; fake LLM returns suggestions JSON; assert chips render and fake LLM saw request from SW (no page-origin header) | emad-verify-rovai / emad-live-testing | verification/01-ac01-suggest/screenshot.png; verification/01-ac01-suggest/run.log; verification/01-ac01-suggest/playwright-report.json |
| AC-02 | R2 | V3 | E2E translate fixture page via Header button; assert DOM text replaced; cancel mid-way stops further batches | emad-live-testing | verification/02-ac02-translate/screenshot.png; verification/02-ac02-translate/run.log; verification/02-ac02-translate/playwright-report.json |
| AC-03 | R2 | V3 | E2E Options Test with valid (fake 200) and invalid (fake 401) key; unit: response never contains key | emad-live-testing + vitest | verification/03-ac03-test-key/screenshot.png; verification/03-ac03-test-key/run.log; verification/03-ac03-test-key/playwright-report.json |
| AC-04 | R1 | V2 | Unit test runs ESLint API on a fixture string in `src/sidecar/x.ts` importing `@anthropic-ai/sdk`; expects `no-restricted-imports` | vitest | verification/04-ac04-lint-boundary/run.log |
| AC-05 | R1 | V2 | After `npm run build`, scan `dist/` chunks referenced by sidecar/options HTML for `api.minimax.io` and `x-api-key` | vitest (extend `tests/unit/build.test.ts`) | verification/05-ac05-bundle/run.log |

## Risk Rationale
- AC-01..03 → R2: user-facing behavior moved across a process boundary (D-01, D-02).
- AC-04..05 → R1: static guarantees (D-03).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-01 | regression | `npx vitest run tests/unit/autosuggest.test.ts` and sidecar component tests green |
| AC-05 | perf | Report sidecar chunk size before/after (expect drop: SDK leaves UI bundle) |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing)
- Fake LLM: `ROVAI/tests/integration/fake-llm.ts` (from 004)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
