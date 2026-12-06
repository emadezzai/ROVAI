# 027 real-world-dogfood-fixes — Verification Plan

Status: APPROVED
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Failing regression tests first (unit + 30-task Playwright live extension suite), then fix and re-run all 30 tasks with real Chromium screenshots and storage readback | `cd ROVAI && npm run typecheck && npm run lint && npm run build && npm test && npx playwright test tests/integration/dogfood-30-tasks.test.ts` (emad-verify-rovai) | verification/01-ac01-dogfood-30-tasks/run.log |

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
