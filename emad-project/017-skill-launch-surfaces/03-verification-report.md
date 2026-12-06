# 017 skill-launch-surfaces — Verification Report

Status: VERIFIED

## AC Matrix
| AC | Status | Required | Achieved | Evidence |
|---|---|---|---|---|
| AC-01 | PASS | V3 | V3 | verification/01-ac01-context-menu/run.log; verification/01-ac01-context-menu/screenshot.png; verification/01-ac01-context-menu/playwright-report.json |
| AC-02 | PASS | V3 | V3 | verification/02-ac02-omnibox/run.log; verification/02-ac02-omnibox/screenshot.png; verification/01-ac01-context-menu/playwright-report.json |
| AC-03 | PASS | V3 | V3 | verification/03-ac03-toolbar-cap/run.log; verification/03-ac03-toolbar-cap/state-after.txt; verification/03-ac03-toolbar-cap/screenshot.png; verification/01-ac01-context-menu/playwright-report.json |
| AC-04 | PASS | V3 | V3 | verification/04-ac04-slot/run.log; verification/04-ac04-slot/screenshot.png; verification/01-ac01-context-menu/playwright-report.json |
| AC-05 | PASS | V2 | V2 | verification/05-ac05-restricted/run.log |
| AC-06 | PASS | V2 | V2 | verification/06-ac06-rebuild/run.log |

Storage proof verified via `tools/evidence.py snapshot`:
- `verification/03-ac03-toolbar-cap/db-proof.json` (`unchanged` PASS)

## Tests Added or Updated
| AC | Type | Test file | Action |
|---|---|---|---|
| AC-01 | e2e | ROVAI/tests/integration/skills-launch.test.ts | created |
| AC-02 | unit | ROVAI/tests/unit/skills-launch.test.ts | created |
| AC-03 | component | ROVAI/tests/unit/skills-settings.test.tsx | updated |
| AC-04 | component | ROVAI/tests/unit/pinned-skills.test.tsx | created |
| AC-05 | unit | ROVAI/tests/unit/skills-launch.test.ts | created |
| AC-06 | unit | ROVAI/tests/unit/context-menu.test.ts | updated |
| AC-01 | unit | ROVAI/tests/unit/router.test.ts | updated |

## Visual Loop Feedback
| Pass | Surface | Observation | Verdict |
|---|---|---|---|
| Pass 1 | Options + NTP + Inline Popover + Sidecar | Options inline cap alert, NTP "Quick Brief" pinned pill row, webpage inline popover skill buttons, and launched Sidecar result with `/quick-brief` badge all render crisply without overlap or emoji | PASS |

## Gate Commands Executed
- `cd ROVAI && npm run typecheck` -> exit 0
- `cd ROVAI && npm run lint` -> exit 0
- `cd ROVAI && npm run build` -> exit 0
- `cd ROVAI && npx vitest run tests/unit/skills-launch.test.ts tests/unit/context-menu.test.ts tests/unit/pinned-skills.test.tsx tests/unit/skills-settings.test.tsx tests/unit/router.test.ts tests/unit/manifest.test.ts tests/unit/actions-dispatch.test.ts tests/unit/search-box.test.tsx` -> 8 files, 34 passed
- `cd ROVAI && npx playwright test tests/integration/skills-launch.test.ts tests/integration/skills-site.test.ts tests/integration/skills-agent-picks.test.ts` -> 5 passed
