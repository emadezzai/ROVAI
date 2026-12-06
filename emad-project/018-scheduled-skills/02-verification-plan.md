# 018 scheduled-skills — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with fake timers + chrome.alarms/notifications mocks; Playwright `dist/` + fake LLM, alarms fired via SW evaluate (`chrome.alarms.onAlarm.dispatch` shim used by existing `scheduled-tasks.test.ts`); live dev app
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Unit `nextRuns` DST table; e2e: create weekdays 08:30 → dialog shows 3 times, storage + `chrome.alarms.get` snapshot | vitest + playwright + emad-live-testing + evidence.py snapshot | verification/01-ac01-create/run.log; verification/01-ac01-create/screenshot.png; verification/01-ac01-create/playwright-report.json; verification/01-ac01-create/db-proof.json |
| AC-02 | R3 | V4 | Unit `dueSince`/`detectMissed` with lastRunAt across a weekend → exactly one missed entry, no AgentTask constructed; IDB snapshot; interrogate catch-up storm brief | vitest + evidence.py snapshot + emad-interrogate | verification/02-ac02-missed/run.log; verification/02-ac02-missed/db-proof.json; verification/02-ac02-missed/interrogate.md |
| AC-03 | R2 | V3 | Unit: 3 failures → paused, one notification; storage snapshot | vitest + evidence.py snapshot | verification/03-ac03-autopause/run.log; verification/03-ac03-autopause/db-proof.json |
| AC-04 | R3 | V4 | e2e: scheduled workflow with approval → status waiting, notification, Results Review opens card; fake page never receives the post-gate click; interrogate | playwright + evidence.py snapshot + emad-interrogate | verification/04-ac04-gate/run.log; verification/04-ac04-gate/screenshot.png; verification/04-ac04-gate/db-proof.json; verification/04-ac04-gate/interrogate.md |
| AC-05 | R4 | V5 | Property test (seeded, 500 generated v1 stores): migrate ×1 == ×N, interval mapping, prompt preserved; broken variant (non-idempotent) must fail; live seeded-profile storage before/after | vitest + emad-formal-verification + evidence.py snapshot | verification/05-ac05-migration/run.log; verification/05-ac05-migration/broken-variant.log; verification/05-ac05-migration/db-proof.json |
| AC-06 | R2 | V3 | Unit: notification payload has title + ≤80-char summary only; click opens Results with runId | vitest + emad-live-testing | verification/06-ac06-notify/run.log; verification/06-ac06-notify/screenshot.png |
| AC-07 | R2 | V3 | Component test: interval under 15 min blocked inline; storage unchanged | vitest + evidence.py snapshot --expect unchanged | verification/07-ac07-min-interval/run.log; verification/07-ac07-min-interval/db-proof.json |

## Side gates
- Regression: `tests/unit/scheduled-tasks.test.ts` (updated), agent tool `schedule-task` legacy args, full gate.

## Verification Infrastructure Lifecycle
- AC-05 V5 → `emad-formal-verification` card.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
