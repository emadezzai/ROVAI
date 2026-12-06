# 018 scheduled-skills — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014, 015 (runner + approval via 022) DONE. Creates `skillRuns` store + `recordRun()` (AD-18, AD-20). Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- `background/scheduled-tasks.ts`: `ScheduledTask{id,prompt,interval,enabled,createdAt,lastRunAt}` in `chrome.storage.local['scheduledTasks']`; `chrome.alarms` periodic (`sched:<id>`); run = `new AgentTask({initialPrompt: prompt, slot:'agent', maxSteps:30})` + `notifyTaskDone`.
- UI: `options/sections/Tasks.tsx` (list/edit/toggle via MSG) and `sidecar/components/TasksPanel.tsx` (Scheduled section).
- Agent tool `background/tools/schedule-task.ts` creates prompt schedules.

Target: v2 schedule records referencing a skill + inputs with calendar recurrence; one-shot alarms re-armed after each run (`when = nextRunAt`); missed-run detection at SW start; a run queue (≤2); results recorded in `skillRuns` and shown in sidecar Results.

```mermaid
flowchart TD
  AL[alarms.onAlarm sched:<id>] --> Q[queue ≤2 concurrent]
  BOOT[SW start] --> MISS[detectMissed → Missed entries, re-arm]
  Q --> RUN[runSchedule: open target tab → runtime.startSkillTask / AgentTask(prompt)]
  RUN --> REC[recordRun start/end → IDB skillRuns]
  RUN -->|approval| AP[requestApproval → status waiting + notify]
  REC --> NOTE[notify title + 1-line summary]
  REC --> RES[sidecar Results view]
  RUN --> ARM[nextRunAt → alarms.create when]
```

## 2. Caller usage sketch
```ts
const s = await saveSchedule({ skillId, inputs, recurrence: { kind: 'weekdays', at: '08:30' }, tz: 'Africa/Cairo', target: 'background', notify: { inbox: true, system: true, onlyOnChange: false } });
nextRuns(s.recurrence, s.tz, Date.now(), 3);  // preview in dialog
await recordRun({ skillId, trigger: 'schedule', scheduleId: s.id });  // → runId
```

## 3. Candidates
| | A: one-shot alarm re-armed to computed `nextRunAt` | B: periodic 15-min tick scanning all schedules |
|---|---|---|
| Exact times (08:30 weekdays) | yes | ±15 min |
| SW wakeups | per due run | 96/day always |
Winner: **A**.

## 4. Contracts
- `ROVAI/src/shared/schedules/recurrence.ts` (new, pure): `nextRunAt(rec, tz, from) → number`, `nextRuns(…, n)`, `dueSince(rec, tz, lastRunAt, now) → number[]`; tz via `Intl.DateTimeFormat` offsets (DST-safe test table for Africa/Cairo, Europe/Berlin, America/New_York).
- `ROVAI/src/background/scheduled-tasks.ts` (refactor, same file): v2 type (design §7); `migrateV1()` at SW start (idempotent: v1 records have `interval`, no `recurrence`); `saveSchedule` validates min 15 min (`everyHours ≥ 1` or `hourly` treated as 60 min) and required inputs; `onAlarm` → enqueue; `detectMissed()` at startup → one `Missed` run per schedule (status `missed`, no execution, R2); failStreak + auto-pause at 3 + single notification (R3).
- Run target (R5): `background` → `chrome.windows.create({ url, state: 'minimized', focused: false })`, tab closed after run; `matchingTab` → first tab whose URL matches skill `matches` (016) else background.
- Execution: skill → `runtime.startSkillTask(skill, { tabId, inputs, trigger:'schedule', runId })` (workflow → 015 runner; prompt/tools skill → AgentTask with skill applied as user-chosen); prompt schedule → existing AgentTask path.
- Approval in scheduled runs: runner's `requestApproval` with `runId` → run status `waiting`, `notifyTaskDone(title:"<skill> needs your approval")`, Results "Review" opens panel with the pending card (AD-19).
- `ROVAI/src/background/skills/runs.ts` (new, AD-20): `recordRun(start)`, `finishRun(runId, {status, summary, error, usage})`, `listRuns({skillId?, scheduleId?, limit})`; IDB store `skillRuns` (`DB_VERSION +1`, indexes `skillId`, `scheduleId`, `startedAt`). 023 extends.
- Notifications (R7): title + ≤80-char summary, no page content; click → open side panel on Results with `runId`.
- Agent tool `schedule-task.ts`: gains optional `skillSlug`, `at`, `days`; old args still work.
- MSG: `SCHEDULES_LIST/SAVE/DELETE/RUN_NOW`, `RUNS_LIST` (reuse existing scheduled MSG types where present; AD-17).

## 5. Data & migration
- Storage key unchanged `scheduledTasks`; records gain `v:2`. Expand: v1 read path kept one release; migration writes v2 and keeps `prompt`. Rollback: v1 build ignores unknown fields; `interval` kept on migrated records for that reason.
- `skillRuns` retention enforced by 023 (here: cap 200 per scheduleId on insert).
- Concurrency: queue in memory + `chrome.storage.session['sched.queue']` to survive SW restart.

## 6. UI contract
| Component | File |
|---|---|
| Schedules table + New/Edit dialog (next 3 runs, inputs, target, notify), failure banner, empty | rewrite `options/sections/Tasks.tsx` → `options/sections/Schedules.tsx` (nav label "Schedules") |
| Results inbox (unread count, Review, Run now) | new `sidecar/components/ResultsView.tsx`; `TasksPanel.tsx` Scheduled section links to it |
| Notification click → Results | `background/notify.ts` |

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Elevation | unattended runs | writes without user | approval gates never auto-approved (R4) | AC-04 |
| Info disclosure | lock-screen notifications | page data shown | title + summary only | AC-06 |
| DoS | many schedules | runaway cost | min 15 min, ≤2 concurrent, auto-pause | AC-03, AC-07 |

## 8. Budgets
Alarm-to-start ≤5 s; SW start missed detection ≤200 ms for 50 schedules.

## 9. Constitution compliance
Tests in project layout; evidence via `tools/evidence.py`; no dependency.

## 10. Ponytail cuts
No cron syntax; no runs while Chrome is closed (D-06); no catch-up.
