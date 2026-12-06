# 010 unify-agent-loop — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-03, AD-05, AD-06, AD-07 · Upstream: 006 (streams/signal), 009 (history module) · Downstream: 011

## 1. Topology
```mermaid
flowchart LR
  subgraph chat USER_ASK (handlers/chat.ts)
    C1[build context: page text/media, skills, memories, system prompt, model route] --> C2[chat/agent-adapter.ts]
  end
  C2 -- "new AgentTask({...chat options, sink})" --> AT[agent/loop.ts AgentTask.run]
  AG[handlers/agent.ts START_AGENT] --> AT
  SC[scheduled-tasks.ts] --> AT
  SA[tools/spawn-subagent.ts] --> AT
  AT --> EX[agent/executor.ts executeTool]
  AT -- AgentEvent --> SINK{sink}
  SINK -- default --> B1[broadcast agent shape (today)]
  SINK -- chat --> B2[broadcast chat shape + conversationId (today's chat.ts messages)]
```

## 2. Caller usage sketch
```ts
// handlers/chat.ts (after)
const task = new AgentTask({
  taskId: turnTaskId,
  systemPrompt,                         // NEW: overrides history.getSystemMessage()
  seedMessages: [...history, userTurn], // NEW: prior text history + current multimodal user content
  tools: readOnly ? READ_ONLY_TOOLS : effectiveTools,   // NEW
  reflection: !isolated,                // NEW: off for isolated lessons
  executorContext: { backgroundFromNtp: isNtpTab, protectedTabId: ntpTabId },  // NEW (passed to createToolContext)
  activeTabId: agentTabId, model: effectiveModel, apiKey: config.apiKey, baseURL: config.baseUrl,
  maxSteps: 60, abortSignal: signal,
  overlay: 'on-first-mutation',         // NEW: chat mounts overlay only when a mutating tool runs; agent tasks: 'at-start' (today)
  sink: chatSink({ conversationId, tabId: agentTabId, mediaOffset }),   // NEW
  checkpoint: false,                    // chat turns not resumed yet (009 YAGNI)
});
const result = await task.start();
```

## 3. Candidates
| | C1: AgentTask + options + event sink (winner) | C2: extract `runToolLoop()` used by both shells |
|---|---|---|
| One engine | yes | loop shared, but 2 shells keep separate overlay/reflection/observation glue |
| Formal coverage | chat inherits `agent-loop-formal` | needs second harness |
| Diff size | larger (options + sink) | smaller |
| Red flags | option creep (guard: ≤7 new options, each removes a chat-only branch) | duplicated glue persists (the original problem) |
Winner C1 (D-01). Principles: one deep module; events instead of direct broadcasts (sink seam = highest test seam).

## 4. Contracts
`ROVAI/src/background/agent/types.ts` — extend `AgentTaskOptions` (today `:5-17`):
```ts
systemPrompt?: string; seedMessages?: GenericMessage[]; tools?: Anthropic.Tool[];
reflection?: boolean;            // default true
overlay?: 'at-start' | 'on-first-mutation' | 'never';   // default 'at-start'
executorContext?: { backgroundFromNtp?: boolean; protectedTabId?: number };
sink?: (e: AgentEvent) => void;  // default: today's broadcastToSidecar mapping
checkpoint?: boolean;            // default true
```
`AgentEvent` union (new, `agent/types.ts`): `token{text}`, `tool_call{id,name,args}`, `tool_result{id,name,ok,formatted}`, `screenshot{dataUrl,tabId}`, `media{images,videos}`, `reflection_required{reason}`, `status{text}`, `done{text, verified:boolean}`, `error{message}`.
- Every current `this.broadcastToSidecar(...)` call (`loop.ts:207,232,253,297,304,311,356,405,449,484,512,534`) becomes `this.emit(event)`; default sink reproduces the exact current agent message shapes (proved by existing agent tests unchanged).
- `ROVAI/src/background/chat/agent-adapter.ts` (new): `chatSink()` maps events to the exact chat.ts message shapes today (`ASSISTANT_TOKEN{token,tabId}`, `TOOL_CALL`, `TOOL_RESULT`, `SCREENSHOT_CAPTURED`, `PAGE_MEDIA`, `ASSISTANT_DONE`, `ERROR`) + `conversationId`; owns `[[shot:N]]` numbering (moved from chat.ts ~`:843,:1105`).
- Chat-only behaviors to port into AgentTask (each guarded by an option): read-only toolset (`chat.ts:44-46`), reflection text (`chat.ts:51-55` vs AgentTask `:207-211` — keep chat's wording for chat, current for agent; parameterize message), isolated no-reflection (`~:920`), NTP background-tab target via `executorContext` (`~:985`), per-mutation overlay mount + extension to touched tabs (`~:995-1020`), Take-Control wait (`waitWhileOverlayPaused` `chat.ts:61-67` ↔ AgentController pause), post-action observation + verified `task_complete` (both have it — keep AgentTask's, diff the chat variant `~:1027-1100` and port any extra rule), "tools ran but no text" confirmation (`~:1140`).
- Tab leases (006) acquired via executor hook `onTabControlled(tabId)` → adapter calls `streams.lease`.
- Delete: chat `while` loop (`chat.ts:854-~1200`), `executeAgentTool` (`ROVAI/src/background/handlers/agent.ts:9-33`) after switching remaining callers (grep) to `executor.executeTool`.

## 5. Characterization first (D-04)
Before ANY engine change, `ROVAI/tests/unit/chat-characterization.test.ts` drives the CURRENT chat USER_ASK path with a scripted fake `stream()` (vi.mock `shared/llm/stream`) and fake tool executor, recording the ordered list of broadcast messages for 6 scenarios: (1) plain answer, (2) read-only ask that tries `browser_act` (tool not offered/denied), (3) browse → `task_complete` verified, (4) text-only after mutation → reflection nudge → complete, (5) isolated lesson with "كويزات" text → no reflection, (6) NTP background tab target + Take-Control pause/resume, plus (7) max turns. Snapshots committed (`toMatchInlineSnapshot` or JSON fixtures). After refactor the same tests must pass unmodified except `conversationId` already present from 006.

## 6. State machine & formal
Reuse `ROVAI/tests/unit/agent-loop-formal.test.ts` + skill `.agents/skills/emad-verify-agent-loop/SKILL.md`; add a configuration matrix over new options (`reflection`, `overlay`, `tools`) so invariants (pause/abort/history tool_use↔tool_result pairing) hold for the chat configuration; keep the existing broken-variant check.

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Elevation | read-only ask | model calls mutating tool | `tools` option limits defs AND executor rejects names not in the offered set | AC-02 scenario 2 + interrogate |
| Tampering | prompt injection drives clicks | pre-existing | unchanged; explicit-completion contract kept | AC-02 |
| DoS | runaway loop | cost | maxSteps 60 preserved | AC-03 |

## 8. Budgets
Per-step overhead ≤5% vs baseline (measure characterization suite wall-time with fake LLM before/after; fail if >5% slower over 20 runs median).

## 9. Constitution
- Art. IV.2 — characterization tests before refactor.
- Art. II.2 — real UI screenshots for AC-04.
- Art. III.3 — background owns loop (unchanged).

## 10. YAGNI cuts
No chat resume after SW death (checkpoint false), no new tools, no prompt edits.
