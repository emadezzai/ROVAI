# 023 skill-run-history — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014, 015, 018 (`skillRuns`, `recordRun`) DONE. Reverse required: NO.

## 1. Current → target
- After 018: `skillRuns` store + `recordRun/finishRun` used only by scheduled runs; runtime hooks `onRunStart/onRunEnd` exist (AD-20).
- Agent traces: `background/agent/trace.ts` per task (store `traces`, index `taskId`).
- `saveSkill` overwrites; no history.
- Target: every trigger records a run through the runtime hooks; runs link to `traces` by `taskId` (no duplicate trace storage); every save snapshots a version; Options gets Runs and Versions tabs.

```mermaid
flowchart LR
  T[slash · agent · schedule · menu · omnibox · inline · ntp · shortcut] --> RT[runtime onRunStart/onRunEnd]
  RT --> R[(skillRuns: status, trigger, version, usage, taskIds)]
  R -.taskIds.-> TR[(traces existing)]
  SAVE[registry.saveSkill] --> V[(skillVersions: snapshot, files hashes)]
  V --> CMP[compareVersions] --> UI[Versions tab]
  R --> RUI[Runs tab stats + table + detail]
  PRIV[(settings.runHistory on/off)] --> RT
```

## 2. Caller usage sketch
```ts
const stats = runStats(await listRuns({ skillId, since: now - 30 * DAY }));   // {count, successRate, medianMs, daily[]}
const detail = await getRunDetail(runId);       // run + trace events from traces store
const diff = compareVersions(await getVersion(id, 6), await getVersion(id, 7)); // field rows, step rows
await restoreVersion(id, 6);                    // creates v8
```

## 3. Candidates
| | A: runs reference existing traces by taskId | B: copy trace events into each run |
|---|---|---|
| Storage | no duplication | 2× trace size |
| Retention coupling | prune runs → prune their traces | independent |
Winner: **A** (trace store already indexed by `taskId`).

## 4. Contracts
- `background/skills/runs.ts` (extend 018): `trigger` union (8 values), `version`, `taskIds: string[]`, `inputs?`, `outputPreview?` (≤2 KB), `usage {inTokens,outTokens,toolCalls}` (from sink events already emitted by `AgentTask`), `model`, `conversationId?`. Retention on insert: >200 per skill or >90 days → delete oldest + their traces (R2). History off (R3): store only `{id, skillId, version, trigger, status, startedAt, endedAt}`.
- `runStats(runs)`: successRate = succeeded/(succeeded+failed) (R6), median duration, daily buckets (30) with failure counts.
- `ROVAI/src/shared/skills/versions.ts` (new): store `skillVersions` (`DB_VERSION +1`, id `${skillId}:${version}`, index `skillId`); `saveSkill` writes version n+1 with `source: edit|import|record|restore` and a one-line `summary` (changed field names); cap 50 (keep v1) (R4); `compareVersions(a,b)` → `{field, before, after}[]` + per-step rows; `restoreVersion` = save snapshot as new version (R5). Files: store sha-256 per path (`crypto.subtle.digest`) to show "file changed" rows without duplicating blobs.
- Privacy setting: `chrome.storage.local['skills.runHistory']` (default on) in Options › Privacy.
- MSG: `RUNS_LIST`, `RUN_DETAIL`, `VERSIONS_LIST`, `VERSION_RESTORE` (AD-17).

## 5. Data & migration
Expand-only new store; existing skills get v1 created lazily on first open of Versions (snapshot of current). Rollback: store ignored by older builds.

## 6. UI contract
New `options/sections/skills/SkillRuns.tsx` (stat strip, segmented filter, table, detail pane with trace/inputs/usage/Open conversation) and `SkillVersions.tsx` (list, two-select compare, field table, Restore). Durations/timestamps mono; status = dot + words; no KPI cards (D-01).

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Info disclosure | stored inputs/outputs | sensitive page data kept | page content never stored; preview ≤2 KB; history off switch | AC-06 |
| Repudiation | approvals / restores | unclear who changed what | version `source` + approval decisions in trace | AC-04, AC-05 |
| DoS | unbounded runs | IDB growth | retention cap on insert | AC-07 |

## 8. Budgets
Runs tab ≤300 ms for 200 runs; compare ≤50 ms.

## 9. Constitution compliance
No dependency; tests in project layout; evidence via `tools/evidence.py`.

## 10. Ponytail cuts
No evals (D-05); tokens only, no currency (D-06); no cross-device aggregation.
