# 009 persist-runtime-state — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — Playwright temp profiles + fake LLM; SW termination via CDP `ServiceWorker.stopAllWorkers` (`context.newCDPSession(page)` → `send('ServiceWorker.enable')`/`stopAllWorkers`) or `chrome://serviceworker-internals`
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | E2E: 2-turn chat (fake LLM), stop SW, ask follow-up; assert fake LLM request body contains turn-1 text and USER_ASK payload has no `history` | emad-live-testing | verification/01-ac01-context/run.log; verification/01-ac01-context/screenshot.png; verification/01-ac01-context/playwright-report.json |
| AC-02 | R3 | V4 | E2E: agent mounts overlay on fixture tab (fake tool_use `browser_act`), stop SW, wake SW (send PING), assert overlay DOM gone ≤2 s; storage snapshot of `overlay:*` before/after; interrogate: SW killed during overlay start | emad-live-testing + emad-interrogate | verification/02-ac02-no-stuck/screenshot.png; verification/02-ac02-no-stuck/db-proof.json; verification/02-ac02-no-stuck/run.log; verification/02-ac02-no-stuck/playwright-report.json |
| AC-03 | R2 | V3 | E2E: slow stream, stop SW mid-stream, assert `stream-interrupted` visible + Retry works | emad-live-testing | verification/03-ac03-interrupted/screenshot.png; verification/03-ac03-interrupted/run.log; verification/03-ac03-interrupted/playwright-report.json |
| AC-04 | R1 | V2 | Unit: keepalive acquire/release ref-count with fake timers; chat stream start/finish calls acquire/release | vitest | verification/04-ac04-keepalive/run.log |
| AC-05 | R1 | V2 | Unit/E2E: dump `storage.session` after runs; no `data:image`; size under 1 MB | vitest + snapshot | verification/05-ac05-hygiene/run.log; verification/05-ac05-hygiene/state-after.txt |

## Risk Rationale
- AC-01/03 → R2: user-visible state across SW lifecycle (D-01, D-02, D-04).
- AC-02 → R3: lockout risk + shared runtime state (D-03).
- AC-04/05 → R1: internal mechanics (D-05).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-02 | regression | `tests/integration/agent-checkpoint.test.ts`, `overlay-show.test.ts`, `barrier.test.ts` green (resume order unchanged) |
| AC-01 | perf | rebuild timing logged |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` — T-05 adds "kill SW" recipe.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
