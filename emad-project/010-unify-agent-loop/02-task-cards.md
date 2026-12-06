# 010 unify-agent-loop — Task Cards

Read first: spine, `02-architecture.md` (esp. §5). Requires 006 + 009 merged. Highest-risk feature: commit after every card. `python3 tools/emad.py enter action 010-unify-agent-loop`.

- [ ] T-01 Characterization suite on OLD code (foundation, commit alone); depends on: 006, 009; references: D-04, AC-02, AC-03.
  - Implementation: create `ROVAI/tests/unit/chat-characterization.test.ts` per arch §5 (vi.mock `ROVAI/src/shared/llm/stream.ts`, tool execution, overlay, debugger; capture `broadcast` calls). Reuse mocking patterns from `ROVAI/tests/unit/chat-tool-loop.test.ts`.
  - Test: `cd ROVAI && npx vitest run tests/unit/chat-characterization.test.ts` green on unmodified engine.
  - Verify: V4 baseline. Evidence: `python3 tools/evidence.py run --dir emad-project/010-unify-agent-loop/verification/02-ac02-parity --name before -- "cd ROVAI && npx vitest run tests/unit/chat-characterization.test.ts"`.
  - Recovery: if a scenario is non-deterministic, fix the mock, never loosen the assertion.

- [ ] T-02 AgentTask event sink (no behavior change); depends on: T-01; references: D-02, AC-01.
  - Implementation: add `AgentEvent` + `sink` option (`ROVAI/src/background/agent/types.ts`), replace every `broadcastToSidecar` call in `ROVAI/src/background/agent/loop.ts` with `emit`; default sink reproduces exact current shapes.
  - Test: existing `agent-*.test.ts` + `agent-loop-formal.test.ts` unchanged and green.
  - Verify: V4.

- [ ] T-03 AgentTask chat options; depends on: T-02; references: D-02, D-05, AC-01, AC-02.
  - Implementation: `systemPrompt`, `seedMessages`, `tools` (+ executor allowlist of offered names), `reflection` (+ message text param), `overlay` modes, `executorContext` (thread into `ROVAI/src/background/agent/executor.ts` → `createToolContext`), `checkpoint`, `onTabControlled` hook. Port extra chat rules found by diffing `chat.ts ~:1027-1100` vs AgentTask observation.
  - Test: extend `agent-loop-formal.test.ts` with option matrix (AC-01); create `ROVAI/tests/unit/agent-options.test.ts` (read-only executor rejects `browser_act`).
  - Verify: V5 for AC-01 (emad-formal-verification; broken variant log).

- [ ] T-04 Switch chat to AgentTask; depends on: T-03; references: D-01, D-03, AC-02, AC-05.
  - Implementation: new `ROVAI/src/background/chat/agent-adapter.ts` (`chatSink`, shot numbering); in `ROVAI/src/background/handlers/chat.ts` replace loop `:854-~1200` with AgentTask construction (arch §2); keep context assembly. Delete `executeAgentTool` (`ROVAI/src/background/handlers/agent.ts:9-33`) after moving callers to `executor.executeTool`.
  - Test: `chat-characterization.test.ts` UNMODIFIED → green; create `ROVAI/tests/unit/single-executor.test.ts` (AC-05 grep).
  - Verify: V4. Evidence: `verification/02-ac02-parity/run.log`, `verification/05-ac05-single-executor/`.

- [ ] T-05 E2E real flows + perf gate; depends on: T-04; references: AC-03, AC-04.
  - Implementation: create `ROVAI/tests/integration/unified-loop.test.ts` (quiz fixture: add `ROVAI/tests/fixtures/pages/quiz.html` with Next button; fake LLM scripted tool_use → task_complete; Mission Control agent start; max-steps case). Perf: run characterization 20× before/after, record medians.
  - Verify: V3. Evidence: `verification/03-ac03-limits/`, `verification/04-ac04-real-flows/`.

- [ ] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: update `.agents/skills/emad-verify-agent-loop/SKILL.md` scope (chat path); full emad-03-action chain incl. emad-interrogate (AC-01, AC-02) and emad-formal-verification evidence; `tools/emad.py finish 010-unify-agent-loop` READY; `04-owner-proof.md`. No push without "Okay, push".
