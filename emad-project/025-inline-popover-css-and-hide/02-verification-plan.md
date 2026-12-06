# 025 inline-popover-css-and-hide — Verification Plan

Status: READY
- UI impact: YES — inline selection popover CSS loading, visual styling, positioning, and visibility hiding on host pages.

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Failing regression test first (unit + Playwright E2E asserting computed styles & `toBeHidden()`), then fix and capture real browser screenshots (selected vs dismissed) | Vitest + Playwright (`inline-hide.test.ts`) + `emad-verify-rovai` | verification/01-ac01-regression/run.log; verification/01-ac01-regression/playwright.json; verification/01-ac01-regression/popover-visible.png; verification/01-ac01-regression/popover-hidden.png |
| AC-02 | R1 | V2 | Unit test checking `manifest.json` content_scripts CSS files exist and `content.css` has no relative `@import`, plus `npm run build` verifying `dist/` | Vitest (`manifest.test.ts`, `popover-html.test.ts`) + `vite build` | verification/02-ac02-css-integrity/run.log |

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
