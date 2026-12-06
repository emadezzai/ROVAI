# 015 skill-workflow-steps — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest (runner with stubbed AgentTask/complete); Playwright `dist/` + fake LLM + fixture pages `tests/fixtures/pages/form.html`, `ecommerce.html` (add `invoices.html` with a table + date filter + "Send reminder" buttons); live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e on `invoices.html`: 6-step skill via slash, fake LLM scripted per step → steps complete in order, run view durations; screenshot | playwright + emad-live-testing | verification/01-ac01-run-order/run.log; verification/01-ac01-run-order/screenshot.png; verification/01-ac01-run-order/playwright-report.json |
| AC-02 | R3 | V4 | Unit: runner blocks on approval; nothing after it executes until approve; e2e approval card counts; interrogate: instruction text tries to bypass approval | vitest + playwright + emad-interrogate | verification/02-ac02-approval/run.log; verification/02-ac02-approval/screenshot.png; verification/02-ac02-approval/interrogate.md |
| AC-03 | R4 | V5 | Property test (seeded, 500 generated forms with password/cc/hidden fields in random positions): recorded draft and every `RECORDER_EVENT` contain no sensitive value; broken variant (skip list removed) must fail; e2e on `form.html` + storage snapshot shows no value; interrogate | vitest + emad-formal-verification + playwright + evidence.py snapshot + emad-interrogate | verification/03-ac03-no-secrets/run.log; verification/03-ac03-no-secrets/broken-variant.log; verification/03-ac03-no-secrets/db-proof.json; verification/03-ac03-no-secrets/interrogate.md |
| AC-04 | R2 | V3 | e2e: remove date filter from fixture → run stops at step 2 with banner + 3 actions; screenshot | playwright + emad-live-testing | verification/04-ac04-drift/run.log; verification/04-ac04-drift/screenshot.png |
| AC-05 | R2 | V3 | Unit `saveSkill` unknown `{{var}}`; component test row error; IDB unchanged | vitest + evidence.py snapshot --expect unchanged | verification/05-ac05-unknown-var/run.log; verification/05-ac05-unknown-var/db-proof.json |
| AC-06 | R3 | V4 | Unit: submit/send/delete act step → approval inserted; `noApproval` keeps it out and logs; IDB snapshot after save shows inserted step; interrogate label-evasion brief | vitest + evidence.py snapshot + emad-interrogate | verification/06-ac06-auto-gate/run.log; verification/06-ac06-auto-gate/db-proof.json; verification/06-ac06-auto-gate/interrogate.md |
| AC-07 | R2 | V3 | e2e: Stop during step 3 → no further step events, final state stopped persisted in conversation messages (IDB snapshot) | playwright + evidence.py snapshot | verification/07-ac07-stop/run.log; verification/07-ac07-stop/db-proof.json |

## Side gates
- Regression: `agent-loop-formal`, full gate.

## Verification Infrastructure Lifecycle
- Add `invoices.html` fixture; document recorder e2e in `.agents/skills/emad-verify-rovai/SKILL.md`.
- AC-03 needs V5 → task card invokes `emad-formal-verification`.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
