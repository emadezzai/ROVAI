# 028 conversation-pdf-export — Verification Plan

Status: APPROVED
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Live Chromium MV3 extension E2E: send Arabic+code conversation in Sidecar, click Export PDF, verify opened print.html renders framed header + bordered turn cards + RTL + code block, capture screen & print-emulated screenshots | `cd ROVAI && npx playwright test tests/integration/conversation-pdf-export.test.ts` (emad-verify-rovai) | verification/01-ac01-pdf-export-e2e/run.log |
| AC-02 | R1 | V2 | Vitest unit tests for `renderPrintPage` structured conversation cards, legacy markdown compatibility, empty-turn guard, and `exportConversationToPdf` staging | `cd ROVAI && npx vitest run tests/unit/conversation-pdf-export.test.ts` (emad-verify-rovai) | verification/02-ac02-unit/run.log |

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
