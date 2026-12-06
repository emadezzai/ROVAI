# 020 skill-structured-output — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest; Playwright `dist/` + fake LLM (queued `skill_output` tool_use with valid/invalid payloads) on `tests/fixtures/pages/ecommerce.html`; live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e: fake LLM `skill_output` valid rows → table with columns in order; screenshot | playwright + emad-live-testing | verification/01-ac01-table/run.log; verification/01-ac01-table/screenshot.png; verification/01-ac01-table/playwright-report.json |
| AC-02 | R1 | V2 | Unit `validateOutput` missing required → flagged; component test "missing" cell + count | vitest | verification/02-ac02-missing/run.log |
| AC-03 | R2 | V3 | e2e: two invalid payloads → raw answer + banner, no table; fake LLM saw 2 is_error tool_results | playwright | verification/03-ac03-mismatch/run.log; verification/03-ac03-mismatch/screenshot.png |
| AC-04 | R2 | V3 | Unit `toCsv` (BOM, quotes, CRLF, formula prefix, Arabic); e2e download file bytes checked | vitest + playwright | verification/04-ac04-csv/run.log |
| AC-05 | R2 | V3 | e2e: Send to skill → target turn starts with `{{rows}}` arg (fake LLM request body), non-matching skills disabled | playwright | verification/05-ac05-chain/run.log |
| AC-06 | R2 | V3 | Component test duplicate names blocked; IDB unchanged | vitest + evidence.py snapshot --expect unchanged | verification/06-ac06-columns/run.log; verification/06-ac06-columns/db-proof.json |

## Side gates
- Regression: `chat-tool-loop`, `agent-loop-formal`, full gate.

## Verification Infrastructure Lifecycle
- No change.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
