# 010 unify-agent-loop — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — vitest with mocked `stream()`; Playwright temp profiles + fake LLM for AC-04
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R4 | V5 | Extend `agent-loop-formal.test.ts` with chat option matrix; exhaustive pause/abort/step interleavings; broken variant (drop a tool_result) must fail; plus V4 interrogate | emad-formal-verification + emad-verify-agent-loop + emad-interrogate | verification/01-ac01-formal/run.log; verification/01-ac01-formal/broken-variant.log |
| AC-02 | R3 | V4 | Characterization suite (7 scenarios) green on OLD code (red-proof: committed before refactor) and unchanged-green on NEW code; interrogate read-only escalation | vitest + emad-interrogate | verification/02-ac02-parity/before.log; verification/02-ac02-parity/run.log |
| AC-03 | R2 | V3 | Characterization scenario 7 + e2e with fake LLM that always calls a tool: stops at 60 with the same message | vitest + emad-live-testing | verification/03-ac03-limits/run.log; verification/03-ac03-limits/screenshot.png; verification/03-ac03-limits/playwright-report.json |
| AC-04 | R2 | V3 | E2E dev build: quiz fixture ask (fake tool_use click Next → task_complete) and Mission Control agent task; screenshots during (overlay visible) and after (removed) | emad-live-testing | verification/04-ac04-real-flows/screenshot.png; verification/04-ac04-real-flows/run.log; verification/04-ac04-real-flows/playwright-report.json |
| AC-05 | R1 | V2 | Unit grep: no `executeAgentTool`, no `turnsWithToolCalls` in `src/` | vitest | verification/05-ac05-single-executor/run.log |

## Risk Rationale
- AC-01 → R4: state machine (pause/abort/history pairing) (D-01).
- AC-02 → R3: shared core refactor (D-02, D-04).
- AC-03/04 → R2: user-visible behavior (D-05).
- AC-05 → R1: structure (D-03).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-02 | regression | `tests/integration/agent-*.test.ts`, `llm-tool.test.ts`, `overlay-pause.test.ts` baseline vs head |
| AC-02 | perf | characterization wall-time median of 20 runs, ≤5% regression |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` and `.agents/skills/emad-verify-agent-loop/SKILL.md` (update scope note: now covers chat path) — T-06.

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
