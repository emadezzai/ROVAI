# 015 skill-workflow-steps — Verification Report

Status: PASS

## Summary
Executed static typecheck, ESLint (`--max-warnings 178`, 0 errors), Vite MV3 build, 8 Vitest test files (21/21 passing including 500-form seeded V5 recorder privacy property test + broken-variant failure proof), and real Chromium Playwright MV3 extension E2E (`skills-workflow.test.ts`) against local `invoices.html` and `form.html` fixtures plus `fake-llm.ts`.

## AC Matrix
| AC | Status | Required | Achieved | Evidence |
|---|---|---|---|---|
| AC-01 | PASS | V3 | V3 | verification/01-ac01-run-order/run.log; verification/01-ac01-run-order/screenshot.png; verification/01-ac01-run-order/playwright-report.json |
| AC-02 | PASS | V4 | V4 | verification/02-ac02-approval/run.log; verification/02-ac02-approval/screenshot.png; verification/02-ac02-approval/playwright-report.json; verification/02-ac02-approval/interrogate.md |
| AC-03 | PASS | V5 | V5 | verification/03-ac03-no-secrets/run.log; verification/03-ac03-no-secrets/broken-variant.log; verification/03-ac03-no-secrets/state-after.txt; verification/03-ac03-no-secrets/screenshot.png; verification/03-ac03-no-secrets/playwright-report.json; verification/03-ac03-no-secrets/interrogate.md |
| AC-04 | PASS | V3 | V3 | verification/04-ac04-drift/run.log; verification/04-ac04-drift/screenshot.png; verification/04-ac04-drift/playwright-report.json |
| AC-05 | PASS | V3 | V3 | verification/05-ac05-unknown-var/run.log; verification/05-ac05-unknown-var/state-after.txt; verification/05-ac05-unknown-var/screenshot.png; verification/05-ac05-unknown-var/playwright-report.json |
| AC-06 | PASS | V4 | V4 | verification/06-ac06-auto-gate/run.log; verification/06-ac06-auto-gate/state-after.txt; verification/06-ac06-auto-gate/interrogate.md |
| AC-07 | PASS | V3 | V3 | verification/07-ac07-stop/run.log; verification/07-ac07-stop/state-after.txt; verification/07-ac07-stop/screenshot.png; verification/07-ac07-stop/playwright-report.json |

## Tests Added or Updated
| AC | Type | Test file | Action |
|---|---|---|---|
| AC-05, AC-06 | unit | ROVAI/tests/unit/skills-workflow-schema.test.ts | created |
| AC-01, AC-02, AC-07 | unit | ROVAI/tests/unit/skills-workflow-runner.test.ts | created |
| AC-03 | unit | ROVAI/tests/unit/selector.test.ts | created |
| AC-03 | unit | ROVAI/tests/unit/recorder-privacy.test.ts | created |
| AC-04, AC-07 | component | ROVAI/tests/unit/skill-run-view.test.tsx | created |
| AC-05, AC-06 | component | ROVAI/tests/unit/skill-steps-tab.test.tsx | created |
| AC-03 | unit | ROVAI/tests/unit/router.test.ts | updated |
| AC-01, AC-02, AC-03, AC-04, AC-07 | e2e | ROVAI/tests/integration/skills-workflow.test.ts | created |

## Visual Loop Feedback
| Pass | Surface | Observation | Verdict |
|---|---|---|---|
| 1 | Sidecar Approval & Run View (`verification/02-ac02-approval/screenshot.png`) | Initial capture showed top-right user message bubble overlapping Pause/Stop buttons on SkillRunView and empty extract preview row from `task_complete` summary. | FAIL |
| 2 | Sidecar Approval & Run View (`verification/02-ac02-approval/screenshot.png`) | Added `flex-shrink: 0; position: relative; z-index: 3` on run/approval panels in `components.css` and extracted `task_complete` summary in `workflow-steps.ts`; controls and extracted `overdue` preview render cleanly. | FIXED |
| 1 | Sidecar 6-Step Complete (`verification/01-ac01-run-order/screenshot.png`) | All 6 workflow steps display sequential checkmarks and millisecond timings with clean done badge. | PASS |
| 1 | Sidecar Drift Banner (`verification/04-ac04-drift/screenshot.png`) | Failed step 2 stops cleanly with error alert and Let agent find it, Show me, and Retry actions. | PASS |
| 1 | Options Steps Builder (`verification/05-ac05-unknown-var/screenshot.png`) | Steps 1..6 cards display step type/onFail selects, output var, selector, Record steps, and Test run controls cleanly. | PASS |
| 1 | Web Form Recorder (`verification/03-ac03-no-secrets/screenshot.png`) | Form with injected password field renders cleanly while recorder outline clears on stop and omits password from draft steps. | PASS |
| 1 | Sidecar Stopped Run (`verification/07-ac07-stop/screenshot.png`) | Clicking Stop halts step 5 approval immediately, displays `stopped` status badge, and persists stopped confirmation message. | PASS |
