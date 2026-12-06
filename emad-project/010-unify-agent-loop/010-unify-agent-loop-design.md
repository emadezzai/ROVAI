# 010 unify-agent-loop — feature design

- Feature ID: 010 · Phase 2 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 006 (stream registry/abort), 009 (history source) · Downstream: 011
- UI impact: YES (no visual change intended; verified by screenshots of chat + agent flows)
- Reverse required: NO

## 1. Current Baseline (verified)
- Chat loop: `ROVAI/src/background/handlers/chat.ts:854` `while (turnsWithToolCalls < maxToolTurns …)`; executes via `executeAgentTool` (`:1005`, exported from `ROVAI/src/background/handlers/agent.ts`).
- Chat-only behaviors inside that loop: read-only toolset `:44-46`; reflection nudge `:51-55`; isolated-lesson no-reflection `~:920`; NTP background-tab target `~:985`; overlay mount + Take-Control pause `:61-67,~:995`; post-action observation + verified `task_complete` `~:1027-1100`; screenshot `[[shot:N]]` numbering `~:843,~:1105`.
- AgentTask loop: `ROVAI/src/background/agent/loop.ts:194` with `executor.executeTool` `:132,:361`, checkpoint/resume (`agent/checkpoint.ts`, `agent/resume.ts`).
- Formal invariants cover only AgentTask: `ROVAI/tests/unit/agent-loop-formal.test.ts`, skill `emad-verify-agent-loop`. Existing chat test: `ROVAI/tests/unit/chat-tool-loop.test.ts`.
- Preserve: every behavior above. Avoid: changing prompts. Risk: subtle regressions in quiz/course flows.

## 2. Scope
In: AgentTask options (D-02), chat handler delegation, delete duplicate executor path, characterization tests.
Out: prompt changes, new tools, UI changes.

## 3. Target shape
```mermaid
flowchart LR
  ASK[USER_ASK] --> CTX[chat/context.ts\npage text, media, skills, history]
  CTX --> AT["AgentTask({toolset, reflection, workTarget, onToken, onMedia, signal})"]
  AGENT[START_AGENT] --> AT
  SCHED[scheduled-tasks] --> AT
  SUB[spawn-subagent] --> AT
  AT --> EX[executor.executeTool]
  EX --> TOOLS[(tool registry + MCP)]
```

## 4. States (AgentTask, unchanged + chat options)
```mermaid
stateDiagram-v2
  [*] --> running
  running --> paused: overlay Take Control / pause()
  paused --> running: resume()
  running --> complete: verified task_complete | text answer (no browser touched)
  running --> running: text-only answer after browser touched & reflection on → nudge
  running --> failed: error | maxSteps
  running --> aborted: signal / abort()
  paused --> aborted: abort()
```
| UI state | Visible | Recovery |
|---|---|---|
| Streaming tokens | as today | Stop |
| Tool step | tool chips/screenshots as today | — |
| Paused (Take Control) | overlay "paused" | Resume |
| Max steps | existing limit message | resend |
| Error | existing error block | retry |

## 5. Rules
- R1: Exactly one loop (`AgentTask.run`) and one executor (D-01, D-03).
- R2: `toolset:'readOnly'` exposes only page readers + `browser_get_url_content` + `task_complete` (from `chat.ts:44-46`).
- R3: Explicit-completion contract: once a mutating tool ran, only a verified `task_complete` ends the turn.
- R4: Abort via 006 signal reaches the in-flight LLM call and tool within 500 ms.
- R5: Characterization tests land and pass on the OLD code before the refactor commit (D-04).

## 6. Acceptance Criteria
AC-01: Formal invariants cover chat — Given the chat path, When `agent-loop-formal` suite runs, Then pause/abort/history-pairing invariants hold, and a broken variant (unpaired tool_result) fails. [R4 · V5]
AC-02: Behavior parity — Given the characterization suite (read-only ask, browse+task_complete, reflection nudge, isolated lesson, NTP background tab, Take Control pause), When run before and after, Then identical outcomes. [R3 · V4]
AC-03: Limits — Given a model that never completes, When the turn runs, Then it stops at the same max as today with the same message. [R2 · V3]
AC-04: Real flows — Given the dev build, When user asks "click Next on this quiz" and an agent task from Mission Control, Then both complete with overlay shown and removed. [R2 · V3 · screenshots]
AC-05: Single executor — Given the codebase, When grepped, Then `executeAgentTool` and the chat `while` loop no longer exist. [R1 · V2]

## 7. Non-functional
- No added latency per step (>5% regression fails). Token use unchanged.

## 8. Owner Summary
Today the chat and the "agent task" are two separate robots doing the same job with copied rules; fixes land in one and not the other. After this they're one robot. You shouldn't notice anything, except bugs fixed once now stay fixed everywhere. Proof: the same scenario tests run before and after with identical results + screenshots.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01 | §5 R1 | AC-01 | R4 | V5 |
| D-02, D-04 | §3, §5 R5 | AC-02 | R3 | V4 |
| D-05 | §5 | AC-03 | R2 | V3 |
| D-02 | §3 | AC-04 | R2 | V3 |
| D-03 | §5 R1 | AC-05 | R1 | V2 |
