# 015 skill-workflow-steps — feature design

- Feature ID: 015 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (skill resolution path)
- UI impact: YES — Options › Skills › Steps tab, Sidecar recorder and run view
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- `SkillSchema.kind ∈ {prompt, tools}`; one instruction string; no ordering.
- Agent already has the primitives: `browser-act.ts`, `browser-act-batch.ts`, `navigate.ts`, `find-elements.ts`, `ask-user.ts`, `task-complete.ts` in `background/tools/`; pause/abort in `agent/controller.ts`; checkpoints in `agent/checkpoint.ts`.
- Content events already observed in `content/events.ts` (usable for recording).

## 2. Scope
In: `kind:'workflow'` with ordered steps; step types Open page, Act, Extract, Ask model, Approval, Run skill; per-step failure policy; named outputs `{{var}}`; recorder; run view with pause/stop/approve.
Out: branching/loops (only "for each row" inside an Act step); cross-browser replay; headless runs (018 schedules reuse the same runner in a tab).

## 3. User journeys
- UJ-1 Record: user clicks Record steps → performs the task → Stop → reviews draft steps → marks the date as an input → Save.
- UJ-2 Run: `/weekly-invoice-export week=last` → run view → approval card with counts → Send → done summary.
- UJ-3 Drift: target missing → run stops at that step → "Let agent find it" or "Show me" re-records one step.

## 4. Flow
```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Running: start(inputs)
  Running --> Running: step ok
  Running --> AwaitingApproval: Approval step
  AwaitingApproval --> Running: approve
  AwaitingApproval --> Running: skip
  Running --> Failed: step error + policy Stop
  Running --> Running: step error + policy Agent fixes/Skip
  Failed --> Running: retry / agent fix / re-record
  Running --> Paused: pause
  Paused --> Running: resume
  Running --> Done: last step ok
  Running --> Stopped: stop
  AwaitingApproval --> Stopped: stop
```

## 5. UI / UX
1. Steps tab: table (drag handle, #, type with icon, instruction, target in mono, on-failure). Selected row edits below: instruction, target, on-failure segmented, "Save output as".
2. Recorder: side panel header becomes "Recording · mm:ss" with Discard / Stop. Captured steps stream in; inputs offer "make it an input?". Highlighted element outline on page.
3. Run view: attribution "Running <name> · step n of m"; steps list with duration; approval card with concrete counts and first rows; Stop is a ghost danger button, never primary.
4. Failure: step marked failed with reason; banner explains in plain words; actions Let agent find it (primary) / Show me / Retry step.

| State | Builder | Recorder | Run view |
|---|---|---|---|
| Loading | Table skeleton 4 rows | "Starting recorder…" in header | Steps list renders from definition immediately, all pending |
| Empty | "No steps yet" + Record / Add step | Header + "Do the task in this tab" hint | — |
| Populated | Table + editor | Streaming steps | Progress with durations |
| Pending | Save disabled while validating | Stop → "Saving draft…" | Approval card; Pause/Stop always enabled |
| Validation | Unknown `{{var}}`, empty instruction, Open page without URL → row marked + message | — | Missing input → input form before start |
| Failure | Save error banner, edits kept | Content script not injectable (chrome://) → "Recording isn't allowed on this page" | Step failure banner + recovery actions |
| Locked | Act steps disabled when site permission missing → "Grant access to billing.acme.io" | Same | Same, before start |
| Keyboard | Row `↑↓`, `⌥↑/⌥↓` move, `⌘↵` test run | `esc` = Stop | `↵` approve focused, `esc` = Pause |

## 6. Business rules
- R1 Steps run strictly in order; each Act/Extract runs as one bounded agent sub-task (max 8 tool calls, 60 s) scoped to its instruction and target.
- R2 Approval step always blocks, also in scheduled runs (018: a scheduled run waits and notifies).
- R3 Any Act whose recorded target is a form submit, purchase, delete or send gets an Approval step inserted on save unless the user removes it explicitly (removal is logged).
- R4 Recorder never stores values of password, credit-card (`autocomplete=cc-*`) or `type=hidden` fields.
- R5 Outputs: Extract/Ask model may name an output; later steps reference `{{name}}`. Unknown references block save.
- R6 "Agent fixes" lets the agent re-locate the target; the new selector is proposed, not auto-saved.

## 7. Data
- `SkillSchema`: `kind` adds `'workflow'`; `steps: Step[]` (max 30); `Step = {id, type: 'open'|'act'|'extract'|'ask'|'approval'|'skill', instruction, target?: {selector, label, url?}, onFail: 'stop'|'agent'|'skip', output?: string}`; `inputs` reuse `args`.
- Invariant: workflow skills without steps are invalid; prompt/tools skills ignore `steps`.

## 8. Acceptance criteria
AC-01: Given a 6-step workflow skill When run from the slash menu Then steps execute in order and the run view shows each step's status and duration
AC-02: Given an Approval step When reached Then the run pauses, shows counts and first rows, and nothing after it executes until Approve
AC-03: Given recording on a login form When the user types a password Then no password value appears in the draft steps or storage
AC-04: Given a step whose target is missing and policy Stop When run Then the run stops at that step with the failure banner and Retry/Let agent find it/Show me
AC-05: Given a step referencing {{unknown}} When saving Then save is blocked and the row shows the error
AC-06: Given a recorded submit-button Act step When saving Then an Approval step is inserted before it
AC-07: Given a running workflow When the user presses Stop Then no further step runs and the run is recorded as Stopped
