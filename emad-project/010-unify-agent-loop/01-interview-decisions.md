# 010 unify-agent-loop — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: chat-driven browsing and agent tasks behave identically (pause, stop, completion checks) because they run on one engine.
2. Core problem: two tool loops — `chat.ts:854` (via `executeAgentTool`) and `AgentTask` `loop.ts:194` (via `executor.executeTool`) — copy the same contracts by comment ("same contract as AgentTask").
3. Scope: Large. Highest-risk refactor; behavior must not change.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Which loop survives? | — | `AgentTask` (has checkpoint/resume, formal tests) | Chat-only behaviors become options | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-02 | Chat-only behaviors | — | Options on AgentTask: `toolset: 'full'|'readOnly'`, `reflection: boolean` (off for isolated lessons), `workTarget: 'activeTab'|'backgroundTab'` (NTP), `onToken`, `onMedia` | Deep module, small surface | CONFIRMED (assumption accepted) | §3 | AC-02 |
| D-03 | One tool executor | — | Delete `executeAgentTool` path from `handlers/agent.ts`; all calls via `executor.executeTool` | Single place for tool rules | CONFIRMED (assumption accepted) | §5 | AC-05 |
| D-04 | Safety net before refactor | — | Characterization tests of current chat loop written FIRST (red/green on old code) | Proves parity | CONFIRMED (assumption accepted) | §5 | AC-02 |
| D-05 | Turn limit | — | Chat uses existing `maxToolTurns` value mapped to `maxSteps` | No user-visible change | CONFIRMED (assumption accepted) | §5 | AC-03 |

## ADR-010-1 — One agent engine
Decision: `AgentTask` is the only tool loop; chat handler = context assembly + `new AgentTask({...chatOptions}).start()`. Consequence: chat turns gain checkpoint/resume for free (enables future resume after SW recycle).
