# 023 skill-run-history — feature design

- Feature ID: 023 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (attribution/triggers), 015 (steps trace), 018 (schedule runs share the store)
- UI impact: YES — Options › Skills › Runs tab and Versions tab
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- `ask.ts:260` logs `Applied skill "<slug>"` to the console only; nothing persisted per skill.
- Agent traces exist (`background/agent/trace.ts`, `tools/export-trace.ts`) per task, not linked to skills.
- `saveSkill()` overwrites in place; `updatedAt` only; no versions.

## 2. Scope
In: `SkillRun` records for every trigger; Runs tab (4 stats, filterable table, run detail with trace/inputs/usage, open conversation); `SkillVersion` snapshot per save; compare two versions (field-level, steps by row); restore as new version; retention + privacy toggle.
Out: automated evals/test suites; cross-user analytics; cost in currency.

## 3. User journeys
- UJ-1 Author opens Runs, filters Failed, selects run → sees step 2 failed with "0 matches" → opens Steps to fix.
- UJ-2 After a bad edit, author compares v6→v7 and restores v6 (creates v8).
- UJ-3 Privacy-minded user turns off run history → only counts are kept.

## 4. Flow
```mermaid
flowchart LR
  T[any trigger: slash, agent, schedule, menu, omnibox] --> START[recordRun start: skillId, version, trigger]
  START --> TR[append trace events: step, tool, duration]
  TR --> END[recordRun end: status, error, usage]
  SAVE[saveSkill] --> V[(SkillVersion n+1 snapshot)]
  V --> CMP[compare / restore → version n+2]
```

## 5. UI / UX
1. Runs tab: stat strip (runs 30d, success %, median duration, daily runs sparkline with failures in red) — no cards; filter segmented All/Failed/Stopped; table Started (mono), Trigger, Status (dot + words), Duration (mono, right), Version; detail pane: header with run id/version/model, error banner, trace steps, inputs, usage, Open conversation.
2. Versions tab: list (version, summary, author/source, date); compare view as field table with removed/added tint; Restore button.

| State | Runs | Versions |
|---|---|---|
| Loading | Stat values skeleton; table skeleton 6 rows | List skeleton |
| Empty | "No runs yet" + Test run | Only v1 "Created" |
| Populated | As mockup | As mockup |
| Pending | Running row status "Running · step n of m", live | Restore spinner |
| Validation | — | Compare requires two different versions |
| Failure | Store read error → banner + retry | Restore failure keeps current version |
| Locked | History off → counts only + banner | Built-in skills: versions start at first user edit |
| Keyboard | Table `↑↓` updates detail, `F` toggles Failed filter | List `↑↓`, `⇧`-select second version to compare |

## 6. Business rules
- R1 Every trigger records a run with `trigger ∈ {slash, agent, schedule, contextMenu, inline, omnibox, ntp, shortcut}` and the skill version used.
- R2 Retention: last 200 runs per skill or 90 days, whichever is smaller; traces dropped first under storage pressure.
- R3 Inputs and output previews are stored only if history is on; page content is never stored, only URLs and counts.
- R4 Every save creates a version; versions keep max 50 per skill (oldest pruned except v1).
- R5 Restore never deletes versions; it saves the old snapshot as a new version.
- R6 Success rate counts Succeeded / (Succeeded + Failed); Stopped and Waiting excluded.

## 7. Data
- IDB `skillRuns`: `{id, skillId, version, trigger, startedAt, endedAt, status:'running'|'succeeded'|'failed'|'stopped'|'waiting', error?, steps?: TraceEvent[], inputs?, outputPreview?, usage?: {inTokens, outTokens, toolCalls}, model, conversationId?}` index `[skillId, startedAt]`.
- IDB `skillVersions`: `{skillId, version, snapshot: Skill, files?: hash[], summary, source:'edit'|'import'|'record'|'restore', createdAt}`.

## 8. Acceptance criteria
AC-01: Given a skill run from slash, agent and schedule When each ends Then the Runs table lists 3 rows with the correct trigger, status and version
AC-02: Given a failed workflow run When selected Then the detail pane shows the failing step, its tool calls and the error
AC-03: Given 4 succeeded, 1 failed, 1 stopped runs When the stats render Then success shows 80.0%
AC-04: Given versions v6 and v7 When comparing Then changed fields show old and new values
AC-05: Given Restore v6 on a skill at v7 When confirmed Then v8 equals v6 content and v7 still exists
AC-06: Given run history off When a skill runs Then no inputs, outputs or traces are stored and the count increments
AC-07: Given 201 runs for one skill When a new run is recorded Then the oldest is pruned
