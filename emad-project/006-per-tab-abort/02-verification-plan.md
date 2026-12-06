# 006 per-tab-abort — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — Playwright temp profiles + fake LLM with per-request delay
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R3 | V4 | E2E: sidecar (conv A) + NTP page (conv B) ask concurrently; fake LLM streams distinct tokens "AAA…"/"BBB…" slowly; assert each view contains only its tokens; interrogate: reorder/interleave probes | emad-live-testing + emad-interrogate | verification/01-ac01-parallel/screenshot.png; verification/01-ac01-parallel/run.log; verification/01-ac01-parallel/playwright-report.json |
| AC-02 | R3 | V4 | Unit (red on old code): cancel A leaves B's signal un-aborted; E2E stop A, B completes | vitest + emad-live-testing | verification/02-ac02-cancel/run.log; verification/02-ac02-cancel/screenshot.png; verification/02-ac02-cancel/playwright-report.json |
| AC-03 | R2 | V3 | E2E: send twice quickly in same chat; only second answer rendered; fake LLM saw first request aborted | emad-live-testing | verification/03-ac03-reask/screenshot.png; verification/03-ac03-reask/run.log; verification/03-ac03-reask/playwright-report.json |
| AC-04 | R2 | V3 | Unit + E2E: 3 slow streams then 4th → cap error, fake LLM request count stays 3 | emad-live-testing | verification/04-ac04-cap/screenshot.png; verification/04-ac04-cap/run.log; verification/04-ac04-cap/playwright-report.json |
| AC-05 | R4 | V5 | Exhaustive interleaving test over streams.ts (I1–I5) + broken-variant mutation caught; E2E tab-busy tool result | emad-formal-verification + vitest | verification/05-ac05-lease/run.log; verification/05-ac05-lease/broken-variant.log |
| AC-06 | R3 | V4 | E2E: A on tab1, B on tab2 (agent tool `browser_act` via fake tool_use); A finishes → tab1 overlay gone, tab2 overlay present (screenshots both) | emad-live-testing + emad-interrogate | verification/06-ac06-cleanup/screenshot.png; verification/06-ac06-cleanup/run.log; verification/06-ac06-cleanup/playwright-report.json |

## Risk Rationale
- AC-01/02/06 → R3: shared core concurrency in SW (D-01, D-02, D-06).
- AC-03/04 → R2: user-visible behavior (D-03, D-04).
- AC-05 → R4: lock/lease state machine (D-05).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-01 | regression | `tests/integration/sidecar-send.test.ts`, `ntp-background.test.ts`, `overlay-pause.test.ts` green |
| AC-04 | perf | none beyond cap |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing). Fake LLM (004 T-01) needs `delayMs` per chunk + abort detection — T-01 extends it.
- Formal: `emad-formal-verification` skill for AC-05.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
