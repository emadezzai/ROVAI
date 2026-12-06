# 026 inline-popover-actions-broken — Verification Plan

Status: READY
- UI impact: YES — inline popover button click handling, sidecar auto-open / prompt execution, and on-page `#cc-page-toast` user feedback.

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Playwright E2E clicking `Ask ROVAI` on a host page with sidecar closed: verify `pendingQuickAsk` + `currentSelection` persisted in `chrome.storage.session`, popover hides cleanly, and sidecar receives & renders the prompt with screenshot proof | Playwright (`inline-action.test.ts`, `inline-hide.test.ts`) + `emad-verify-rovai` | verification/01-ac01-inline-action/run.log; verification/01-ac01-inline-action/playwright.json; verification/01-ac01-inline-action/action-sidecar.png |
| AC-02 | R1 | V2 | Vitest unit tests verifying `popover` `mousedown` calls `preventDefault()` and `skills-launch.test.ts` passes, plus `tsc --noEmit` & `eslint` | Vitest (`popover-html.test.ts`, `skills-launch.test.ts`) + `tsc` + `eslint` | verification/02-ac02-unit-guards/run.log |

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
