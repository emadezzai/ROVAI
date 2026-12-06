# 023 skill-run-history — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest + fake-indexeddb; Playwright `dist/` + fake LLM; live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | e2e: run one skill via slash, agent pick and schedule (alarm dispatch) → Runs table 3 rows with trigger/status/version; IDB snapshot | playwright + emad-live-testing + evidence.py snapshot | verification/01-ac01-runs/run.log; verification/01-ac01-runs/screenshot.png; verification/01-ac01-runs/playwright-report.json; verification/01-ac01-runs/db-proof.json |
| AC-02 | R2 | V3 | e2e: failing workflow (015 drift fixture) → detail pane shows failed step, tool calls, error | playwright + emad-live-testing | verification/02-ac02-detail/run.log; verification/02-ac02-detail/screenshot.png |
| AC-03 | R1 | V2 | Unit `runStats` (4 ok, 1 fail, 1 stopped → 80.0%) | vitest | verification/03-ac03-stats/run.log |
| AC-04 | R2 | V3 | Unit `compareVersions` (fields + steps + file hashes); component test renders rows; IDB snapshot of versions | vitest + evidence.py snapshot | verification/04-ac04-compare/run.log; verification/04-ac04-compare/db-proof.json |
| AC-05 | R3 | V4 | Unit + live: restore v6 at v7 → v8 equals v6, v7 kept; IDB before/after; interrogate lost-history brief | vitest + emad-live-testing + evidence.py snapshot + emad-interrogate | verification/05-ac05-restore/run.log; verification/05-ac05-restore/db-proof.json; verification/05-ac05-restore/interrogate.md |
| AC-06 | R3 | V4 | e2e with history off: run stores minimal record only (snapshot shows no inputs/outputPreview/taskIds); interrogate data-retention brief | playwright + evidence.py snapshot + emad-interrogate | verification/06-ac06-privacy/run.log; verification/06-ac06-privacy/db-proof.json; verification/06-ac06-privacy/interrogate.md |
| AC-07 | R2 | V3 | Unit: 201st run prunes oldest + its traces; snapshot counts | vitest + evidence.py snapshot | verification/07-ac07-retention/run.log; verification/07-ac07-retention/db-proof.json |

## Side gates
- Regression: IDB upgrade keeps all stores; 018 tests; full gate.

## Verification Infrastructure Lifecycle
- No change.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
