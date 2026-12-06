# 008 layer-boundaries — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R1 | V2 | Unit: ESLint `lintText` on planted imports per zone (forbidden → error; shared-subfolder & intra-context → no error) | vitest | verification/01-ac01-rule-bites/run.log |
| AC-02 | R1 | V2 | `npm run lint` exit 0 with new overrides; grep count of `no-restricted-imports` = 0 | emad-verify-rovai | verification/02-ac02-zero/run.log |
| AC-03 | R2 | V3 | E2E `tests/integration/onboarding-full.test.ts` + screenshot of Done step + storage readback `onboarding.completed` | emad-live-testing | verification/03-ac03-onboarding/screenshot.png; verification/03-ac03-onboarding/run.log; verification/03-ac03-onboarding/playwright-report.json; verification/03-ac03-onboarding/db-proof.json |
| AC-04 | R1 | V2 | After build, inspect onboarding chunk + its imports for background module markers | vitest (`tests/unit/build.test.ts`) | verification/04-ac04-chunks/run.log |

## Risk Rationale
- AC-01/02/04 → R1: static structure (D-01, D-02, D-05).
- AC-03 → R2: user flow touched by module move (D-03).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-02 | regression | `npm test` and `npx playwright test tests/integration/yt-chapters.test.ts tests/integration/voice-tts.test.ts` green |
| AC-02 | perf | `time npm run lint` before/after |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
