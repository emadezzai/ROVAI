# 015 skill-workflow-steps — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE and 022 DONE (`requestApproval`, AD-19). Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- `AgentTask` supports `tools`, `maxSteps`, `abortSignal`, `sink`, `activeTabId`, `skipInitialObservation` (`background/agent/types.ts`).
- Navigation and DOM tools exist (`background/tools/navigate.ts`, `browser-act.ts`, `find-elements.ts`, `browser-read.ts`); single LLM call helper `shared/llm/complete.ts:21 complete()`.
- Content scripts: `content/events.ts` (barrier/overlay listener, all frames). No recorder, no shared selector builder.

Target: a workflow runner that walks steps in order; Act/Extract run as bounded `AgentTask` sub-tasks; Open page/Approval run without the model; Ask model uses `complete()`. A content-script recorder produces draft steps.

```mermaid
flowchart TD
  START[runtime.startSkillTask kind=workflow] --> WF[background/skills/workflow.ts runWorkflow]
  WF -->|open| NAV[chrome.tabs.update url]
  WF -->|act / extract| SUB[AgentTask maxSteps 8, 60s, target hint, scoped tools]
  WF -->|ask| CMP[complete()]
  WF -->|approval| AP[approval.requestApproval]
  WF -->|skill| NEST[runWorkflow / prompt skill, depth ≤2]
  WF -->|each transition| EV[SKILL_RUN_STATE → sidecar SkillRunView]
  REC[content/recorder.ts] -->|RECORDER_EVENT| RB[background/skills/recorder.ts → draft steps]
```

## 2. Caller usage sketch
```ts
const run = runWorkflow(skill, { tabId, inputs: { week: '2026-W47' }, signal, conversationId, trigger: 'slash' });
for await (const s of run.events) emit({ type: MSG.SKILL_RUN_STATE, ...s });   // {runId, stepId, status, ms, note}
const result = await run.done;   // { status: 'done'|'failed'|'stopped', outputs, failedStep? }
// recorder
await startRecording(tabId); /* user acts */ const draft = await stopRecording(tabId); // Step[]
```

## 3. Candidates
| | A: hybrid runner (steps fix order, bounded sub-agent per step) | B: compile steps into one long agent prompt | C: pure selector replay |
|---|---|---|---|
| Predictable order + gates | yes | no (model may skip) | yes |
| Survives layout drift | yes (agent re-locates) | yes | no |
| Cost | ≤8 tool calls/step | one task | none |
Winner: **A** (D-02).

## 4. Contracts
- `ROVAI/src/background/skills/workflow.ts` (new): `runWorkflow(skill, opts) → { runId, events: AsyncIterable<StepEvent>, done: Promise<WorkflowResult>, pause(), resume(), stop() }`.
  - Step exec: `open` → `chrome.tabs.update(tabId,{url})` + wait `complete` (15 s); `act`/`extract` → `new AgentTask({ initialPrompt: renderStep(step, outputs), tools: scopeTools(skill, BROWSER_TOOLS), maxSteps: 8, abortSignal: stepSignal(60s), skipInitialObservation: false, activeTabId })`; extract asks for JSON (`task_complete` summary parsed) when `output` set; `ask` → `complete({ slot:'chat', system: step.instruction, user: JSON of referenced outputs })`; `approval` → `requestApproval({ title: step.instruction, rows: previewRows(outputs) })`; `skill` → nested run (depth ≤2, `skill-invalid` beyond).
  - Failure policy (R2/R6): `stop` → done `failed` with `failedStep`; `agent` → one retry with "target moved, find it" hint, proposed selector returned in event `note` (not saved); `skip` → continue.
  - `renderStep` substitutes `{{name}}` from inputs/outputs; values JSON-stringified and truncated 8 KB each.
  - Interrupted by SW restart: run marked `interrupted` via existing `background/recovery.ts` inflight pattern; sidecar offers "Resume from step n" (re-calls `runWorkflow` with `startAt`).
- `ROVAI/src/background/skills/recorder.ts` (new) + `ROVAI/src/content/recorder.ts` (new, injected on demand with `chrome.scripting.executeScript` into the top frame): captures `click`, `change`, `submit`, navigation (`webNavigation.onCommitted` in SW); selector = `[data-testid]` → `aria-label` → `#id` → short CSS path (new `content/selector.ts`, unit-tested). Skips `type=password|hidden`, `autocomplete^=cc-`, contenteditable in iframes (R4). Draft → sidecar via `RECORDER_EVENT`; `RECORDER_START/STOP` (AD-17).
- Save-time (`saveSkill`): kind `workflow` requires ≥1 step; unknown `{{var}}` → `skill-invalid` (R5); act step whose target tag is `form`/`button[type=submit]` or label matches `/submit|send|pay|buy|delete|remove|place order/i` → insert approval step before it unless `step.noApproval===true` (logged) (R3).

## 5. Schema (AD-13)
`kind: z.enum(['prompt','tools','workflow'])`; `steps: z.array(StepSchema).max(30).default([])`; `StepSchema = {id, type: enum(open,act,extract,ask,approval,skill), instruction: string.min(1), target?: {selector, label, url?}, onFail: enum(stop,agent,skip).default('stop'), output?: string regex(^[a-z][a-z0-9_]{0,31}$), noApproval?: boolean, skillId?: string}`.

## 6. UI contract
| Component | File |
|---|---|
| Steps tab (table + editor, drag reorder via native HTML5 DnD + `⌥↑/⌥↓`) | new `options/sections/skills/SkillSteps.tsx` |
| Recorder header + draft list | new `sidecar/components/RecorderPanel.tsx` |
| Run view (progress, durations, approval card, failure banner + recovery actions) | new `sidecar/components/SkillRunView.tsx` (approval via 022 `ApprovalCard`) |
| Page highlight while recording | `content/recorder.ts` outline (2px accent, removed on stop) |
States per design §5; Stop is ghost-danger, never primary.

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Info disclosure | recorder | captures passwords/cards | field-type skip list at capture time (never sent) | AC-03 |
| Tampering | step instruction text | injected instruction to skip approval | approval steps are executed by the runner, not the model; model cannot remove steps | AC-02 interrogate |
| Elevation | sub-agent | wanders to other sites | sub-task tools scoped; maxSteps 8; 60 s | unit |
| DoS | nested skills | recursion | depth ≤2, steps ≤30 | unit |

## 8. Budgets
Per step ≤60 s; whole run ≤30 steps; run view update ≤100 ms after event.

## 9. Constitution compliance
010 loop untouched (sub-tasks use public `AgentTask`); evidence via `tools/evidence.py`; no dependency.

## 10. Ponytail cuts
No branching/loops (D-03); no step-level model (D-07); recorder top frame only.
