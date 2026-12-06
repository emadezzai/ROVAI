---
name: emad-verify-agent-loop
description: "Formally verifies ROVAI's AgentController and AgentTask loop pause/abort/history invariants (ROVAI/src/background/agent/controller.ts, loop.ts). Run whenever editing agent loop control flow, pause/resume/abort handling, tool execution loops, or conversation history tool_use/tool_result pairing."
---

# Formal Verification: Agent Loop Control & History Invariants

This skill verifies three safety properties of ROVAI's autonomous browser agent loop (`ROVAI/src/background/agent/`).

## Covered Code & Sync Commit

- **Sync commit:** `6a7f6f62b0f09b9968764e9cbc5ee38d17c33707`
- **Covered files & functions:**
  - `ROVAI/src/background/agent/controller.ts`: `AgentController` (`pause`, `resume`, `abort`, `waitIfPaused`), `shouldStop`
  - `ROVAI/src/background/agent/loop.ts`: `AgentTask.start`, `AgentTask.runStep`
  - `ROVAI/src/background/agent/history.ts`: `ConversationHistory.toAnthropicMessages`
- **Verification suite:** `ROVAI/tests/unit/agent-loop-formal.test.ts`

If any covered file changed after the sync commit, inspect the diff first:
```bash
git diff 6a7f6f62b0f09b9968764e9cbc5ee38d17c33707..HEAD -- ROVAI/src/background/agent/controller.ts ROVAI/src/background/agent/loop.ts ROVAI/src/background/agent/history.ts
```
Update the sync commit here only after confirming `agent-loop-formal.test.ts` still accurately models the updated code.

## Properties Verified

1. **Controller & Stop-Decision Exhaustive State Space (`AgentController + shouldStop`):**
   - *Property:* Across all reachable sequences of `pause`, `resume`, `abort`, `step`, `verify_complete`, and `fatal` up to depth 6 (`maxSteps = 3`), `shouldStop` always stops on `aborted`, `fatal_error`, or `max_steps`, and never stops on `task_complete` when `requiresExplicitCompletion` is true and `completionVerified` is false.
   - *Harm if broken:* The agent either ignores user Abort/Stop, runs past `maxSteps` in an infinite loop, or exits early claiming completion without verifying the page.
2. **No Tool Execution While Paused (`NoToolWhilePaused`):**
   - *Property:* If `controller.pause()` is called while `stream()` is running or between tool calls in a step, `executor.executeTool()` must not execute while `controller.isPaused` is true.
   - *Harm if broken:* When a user clicks Pause or Take Control mid-step, the agent still executes queued browser actions on the page the user just took over.
3. **Balanced `tool_use` / `tool_result` History (`HistoryToolCallsBalanced`):**
   - *Property:* If `controller.abort()` occurs mid-step between tool calls, `history.toAnthropicMessages()` must not retain dangling `tool_use` blocks without matching `tool_result` blocks.
   - *Harm if broken:* Resuming or continuing a checkpointed conversation fails with Anthropic API `400` errors due to unpaired `tool_use` blocks.

## Bounds & Scope

- **Tool used:** Vitest (`ROVAI/tests/unit/agent-loop-formal.test.ts`) running an exhaustive BFS state-space explorer over `AgentController`/`shouldStop` (depth ≤ 6, `maxSteps = 3`) plus deterministic interleaving harnesses driving the real `AgentTask.runStep()`.
- **Why this tool:** Every developer already has Vitest installed; TLA+/TLC (`mise`/`tla2tools.jar`) is not installed by default. Driving the real TypeScript classes avoids model-to-code drift.
- **Out of scope:** Chrome `chrome.storage.session` persistence (`checkpoint.ts`/`resume.ts`), network transport inside `stream()`, and individual tool implementations in `ROVAI/src/background/tools/`.

## How to Run

```bash
cd ROVAI && npx vitest run tests/unit/agent-loop-formal.test.ts
```

## Interpreting Results

- **Real bug vs. harness error:** If `NoToolWhilePaused` or `HistoryToolCallsBalanced` fails, inspect `ROVAI/src/background/agent/loop.ts` (`runStep`). A failure on `executedWhilePaused === true` or mismatched `toolResultIds` vs `toolUseIds` is a real bug in `runStep()`, not a mock artifact — do not weaken the assertion. Only update mocks in `agent-loop-formal.test.ts` if `AgentTask`'s constructor or module imports changed.
- **When a change is intended:** If `shouldStop` or `AgentTask` intentionally changes its contract (with owner/spec approval), update the corresponding property in `ROVAI/tests/unit/agent-loop-formal.test.ts`, prove it still catches a broken variant, and then advance the sync commit above.
