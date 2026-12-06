# 011 split-god-files — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Full `npm test` + `npx playwright test` before (baseline log) and after; pass sets identical | emad-verify-rovai | verification/01-ac01-no-change/before.log; verification/01-ac01-no-change/run.log; verification/01-ac01-no-change/playwright-report.json |
| AC-02 | R0 | V1 | Unit test: line counts of `handlers/chat/*.ts`, `sidecar/App.tsx` ≤500 (non-blank, non-comment) and `index.ts` dispatch ≤60 | vitest | verification/02-ac02-structure/run.log |
| AC-03 | R1 | V2 | ESLint `lintText` of a 600-line generated file under `src/` → `max-lines` error | vitest | verification/03-ac03-ratchet/run.log |
| AC-04 | R2 | V3 | E2E screenshots of 6 sidecar states (empty, streaming, tool step, course study, history drawer, error) before/after; visual diff by inspection | emad-live-testing | verification/04-ac04-states/screenshot.png; verification/04-ac04-states/run.log; verification/04-ac04-states/playwright-report.json |

## Risk Rationale
- AC-01/04 → R2: user-facing code moved (D-03, D-04).
- AC-02 → R0: metrics. AC-03 → R1: lint rule (D-02).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-01 | regression | baseline vs head, same commands |
| AC-01 | perf | bundle size ≤1% delta |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
