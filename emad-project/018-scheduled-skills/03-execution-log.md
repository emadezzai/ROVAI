# 018 scheduled-skills — Execution Log

Status: DONE
Branch: `skills/018-scheduled-skills`
Timesheet Span: `f6b6e3a2-7b1f-446b-9001-1426d15c5e45`

## Cards Completed
- `T-01`: Created `ROVAI/src/shared/schedules/recurrence.ts` (DST-safe `Intl.DateTimeFormat` math for `Africa/Cairo`, `Europe/Berlin`, `America/New_York`, `UTC`); refactored `ROVAI/src/background/scheduled-tasks.ts` with `ScheduleRecordV2`, idempotent `migrateV1()`, `saveSchedule()` validation, and SW startup call in `ROVAI/src/background/sw.ts`.
- `T-02`: Bumped IDB `DB_VERSION = 5` adding `skillRuns` store (`skillId`, `scheduleId`, `startedAt` indexes) in `ROVAI/src/shared/storage/idb.ts`; created `ROVAI/src/background/skills/runs.ts` (`recordRun`, `updateRun`, `finishRun`, `listRuns`, `markRunRead`, `markAllScheduleRunsRead`, `markScheduledRunWaitingApproval`) with 200-run per-schedule retention.
- `T-03`: Implemented one-shot alarm re-arming (`when = nextRunAt`), max-2 concurrent run queue persisted in `chrome.storage.session['sched.queue']`, `detectMissedSchedules()`, 3-failure auto-pause + single alert, `background`/`matchingTab`/`activeTab` resolution, and approval waiting-state pause in `workflow.ts` / `workflow-steps.ts`.
- `T-04`: Updated `ROVAI/src/background/notify.ts` (`<=80`-char lock-screen summary, click deep-linking `pendingOpenResultsRunId` + `SKILL_RUN_STATE`); created `ROVAI/src/sidecar/components/ResultsView.tsx`, integrated into `TasksPanel.tsx`, and added `useResultsDeepLink.ts` in Sidecar `App.tsx`.
- `T-05`: Rewrote `Options` section into `ROVAI/src/options/sections/Schedules.tsx` (skill/prompt toggle, inputs, recurrence picker, Next 3 runs preview, inline `<15 min` validation, paused banner), updated `options/App.tsx` nav label to `Schedules`, wired IPC in `handlers/settings.ts` & `ipc/types.ts`, and extended `schedule_task` agent tool with `skillSlug`, `at`, `days`, and `inputs`.
- `T-06`: Built full `vitest` suite (incl. 500-form V5 migration property test + broken-variant verification log) and Playwright `skills-schedule.test.ts`; captured all 7 `evidence.py` verification folders.
