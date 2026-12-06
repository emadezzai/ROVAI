# Interrogate Log — AC-02 Missed-Run Policy (`018-scheduled-skills`)

## Adversarial Probe: Catch-Up Storm After Weekend Sleep
1. **Closed Browser Over Weekend:** `detectMissedSchedules(now)` runs once on Service Worker startup (`sw.ts`) after `migrateScheduledTasks()`. Calling `dueSince(s.recurrence, s.tz, anchor, now)` returns every skipped timestamp (e.g. 4 days), yet `detectMissedSchedules()` writes **one** `status: 'missed'` `SkillRunRecord` (`Missed N scheduled run(s) while browser was closed`), sets `s.lastRunAt = now`, and re-arms a single one-shot alarm for the *next* future slot (`nextRunAt(s.recurrence, s.tz, now)`).
2. **Zero Agent Execution on Startup:** Verified in `scheduled-tasks.test.ts` that `AgentTask` constructor call count remains `0` across weekend sleep gaps, eliminating catch-up storms and duplicate side effects.

## Result
PASS — Missed runs emit a single inbox entry per schedule with zero replay execution.
