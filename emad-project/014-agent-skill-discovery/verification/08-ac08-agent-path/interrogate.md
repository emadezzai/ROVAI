# V4 Adversarial Interrogation — AC-08 (Tools-Scoped Escape & Blast Radius)

- **Reviewer posture:** single-agent (`inherit-parent` per `PROJECT.md`)
- **Intent:** Ensure when a `kind: 'tools'` skill is active via `use_skill` in `AgentTask` (`loop.ts` + `executor.ts`), the model cannot invoke tools outside `allowedTools` and existing `AgentController` invariants hold.
- **Attack probe:**
  - `skills-agent-picks.test.ts` (`AC-08`): `START_AGENT` activates `scoped-reader` (`allowedTools: ['browser_read']`), fake LLM attempts out-of-scope `browser_act` on step 2.
  - `agent-loop-formal.test.ts` (`emad-verify-agent-loop`): exhaustive BFS + pause/abort/tool-pairing invariants on `AgentTask` / `AgentController`.
- **Observed output:**
  - Step 2 offered only `['task_complete', 'browser_read', 'use_skill']`.
  - Out-of-scope `browser_act` rejected by `ToolExecutor` with `Tool "browser_act" is not permitted in this mode.` (`isError: true`).
  - `agent-loop-formal.test.ts` (3/3) and `chat-tool-loop.test.ts` (6/6) passed.
- **Verified findings:** None surviving.
