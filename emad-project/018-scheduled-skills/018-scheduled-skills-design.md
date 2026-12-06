# 018 scheduled-skills — feature design

- Feature ID: 018 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014 (skill resolution), 015 (approval gates)
- UI impact: YES — Options › Schedules, Sidecar › Results, system notification
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- `background/scheduled-tasks.ts`: `ScheduledTask {id, prompt, interval: hourly|daily|weekly, enabled, createdAt, lastRunAt}` in `chrome.storage.local['scheduledTasks']`, via `chrome.alarms` (`sched:` prefix). Free text only; no time of day, no skill, no run result.
- Created only by the agent tool `background/tools/schedule-task.ts`; no settings UI. Completion → `notifyTaskDone`.

## 2. Scope
In: schedule = skill + inputs + recurrence (hourly n / daily / weekdays / weekly day / every n hours) + time + timezone; run target (background tab or matching tab); Results inbox; notifications; missed-run detection; failure streaks; existing prompt schedules migrated as "prompt" schedules.
Out: server-side runs when Chrome is closed; cron syntax in UI.

## 3. User journeys
- UJ-1 Create "Morning brief, weekdays 08:30" → next runs preview → save.
- UJ-2 08:31 notification → click → panel opens on Results › Morning brief.
- UJ-3 Chrome closed at run time → on next start entry shows "Missed" + Run now (no auto catch-up storm).
- UJ-4 Workflow with approval → run stops at the gate → Results shows Review.

## 4. Flow
```mermaid
stateDiagram-v2
  [*] --> Scheduled
  Scheduled --> Running: alarm fires
  Scheduled --> Missed: SW start finds lastDue > lastRun
  Running --> Succeeded
  Running --> Failed
  Running --> AwaitingApproval
  AwaitingApproval --> Running: approve
  Missed --> Running: Run now
  Succeeded --> Scheduled
  Failed --> Scheduled: streak < 3
  Failed --> Paused: streak = 3 (user notified)
```

## 5. UI / UX
1. Schedules table: toggle, skill + inputs, repeats (words), next run (mono, local time), last run (status dot + word + duration), run count, row menu (Run now, Edit, Duplicate, Delete).
2. New/edit dialog: Skill, Inputs, Repeats + At + timezone, Runs in, When done, Next 3 runs.
3. Results (sidecar): list newest first; unread count; status in the subline; Review/Run now inline.
4. Notification: title "<skill> is ready" + one-line summary; never full content.

| State | Schedules | Results |
|---|---|---|
| Loading | Table skeleton 3 rows | List skeleton |
| Empty | "Nothing scheduled" + New schedule | "No results yet. Scheduled skills report here." |
| Populated | Table + failure banner when streak ≥ 2 | List |
| Pending | Toggle and Run now show spinner on the control | Running row shows "Running · step 2 of 6" |
| Validation | Missing required input; time in the past for one-off; interval < 15 min blocked | — |
| Failure | Row status Failed + reason; auto-pause after 3 with banner | Red subline with reason |
| Locked | Approval-gated skill banner; site sign-in needed | Review button for gated runs |
| Keyboard | Table rows focusable, `↵` edit, `Space` toggle, `⌘N` new | `↑↓ ↵` |

## 6. Business rules
- R1 Minimum interval 15 minutes; `chrome.alarms` granularity respected.
- R2 Missed runs: at SW start, each schedule with a due time since last run becomes one "Missed" entry; no automatic catch-up.
- R3 Three consecutive failures auto-pause the schedule and notify once.
- R4 Approval gates are never auto-approved in scheduled runs.
- R5 Runs open a background tab in a dedicated minimized window unless "Tab matching the skill's site" finds one; tabs opened by the run close after it ends.
- R6 Concurrency: max 2 scheduled runs at once; others queue.
- R7 Notifications contain no extracted page content (privacy on lock screens).

## 7. Data
- `ScheduledTask` v2: `{id, skillId | null, prompt?, inputs: Record<string,string>, recurrence: {kind:'hourly'|'daily'|'weekdays'|'weekly'|'everyHours', at?: 'HH:mm', day?: 0-6, hours?: number}, tz, target: 'background'|'matchingTab', notify: {inbox, system, onlyOnChange}, enabled, failStreak, lastRunAt, nextRunAt}`.
- `ScheduleRun {id, scheduleId, startedAt, endedAt, status, summary, resultRef}` in IndexedDB (shared with 023 runs store).
- Migration: v1 tasks → `skillId:null, prompt`, daily → `daily at 09:00 local`.

## 8. Acceptance criteria
AC-01: Given a schedule weekdays 08:30 When saved Then the dialog showed the next 3 run times and an alarm exists for the next one
AC-02: Given Chrome was closed at the due time When the service worker starts Then exactly one Missed entry with Run now exists and nothing runs automatically
AC-03: Given 3 consecutive failures When the third ends Then the schedule is paused and one notification is shown
AC-04: Given a workflow with an approval step When run by schedule Then it stops at the gate and Results shows Review
AC-05: Given a v1 scheduled task in storage When the extension updates Then it appears in Schedules as a prompt schedule with the same interval
AC-06: Given a completed run with system notification on When it ends Then the notification shows title and one-line summary only and clicking it opens Results on that run
AC-07: Given an interval below 15 minutes When saving Then save is blocked with an inline error
