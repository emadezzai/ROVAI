# 018 scheduled-skills — Owner Proof

Status: READY

## What you asked for
Let users schedule saved skills or prompts on DST-safe calendar recurrences (`interval >= 15 min`, `daily`, `weekdays`, `weekly`), detect missed runs without catch-up replay storms, pause unreliable schedules after 3 failures, keep unattended write approvals blocked until human Review in Sidecar Results, and surface lock-screen-safe desktop notifications.

## What changed
- Created `ROVAI/src/shared/schedules/recurrence.ts` using pure `Intl.DateTimeFormat` timezone calculations across DST transitions (`nextRunAt`, `nextRuns`, `dueSince`).
- Bumped IndexedDB to `DB_VERSION = 5` (`skillRuns` store with `skillId`, `scheduleId`, `startedAt` indexes) in `ROVAI/src/shared/storage/idb.ts` and created `ROVAI/src/background/skills/runs.ts` (`recordRun`, `finishRun`, `listRuns`, `markRunRead`, 200-run per-schedule retention).
- Refactored `ROVAI/src/background/scheduled-tasks.ts` with idempotent `migrateV1()`, `saveSchedule()`, one-shot alarms re-armed via `nextRunAt`, max-2 concurrent run queue persisted in `chrome.storage.session`, startup `detectMissedSchedules()` recording a single `missed` entry without execution replay, 3-failure auto-pause, `background`/`matchingTab`/`activeTab` resolution, and approval waiting-state pause wired into `workflow.ts` / `workflow-steps.ts`.
- Updated `ROVAI/src/background/notify.ts` (≤80-char sanitized body + notification click opening Sidecar Results via `pendingOpenResultsRunId`), created `ROVAI/src/sidecar/components/ResultsView.tsx` + `useResultsDeepLink.ts` inside `TasksPanel.tsx`, rewrote Options `ROVAI/src/options/sections/Schedules.tsx`, and extended `schedule_task` tool (`skillSlug`, `at`, `days`, `inputs`).

## See it yourself
- Options Schedules Page (`emad-project/018-scheduled-skills/verification/01-ac01-create/screenshot.png`): shows Skill mode, Weekdays 08:30 Africa/Cairo, Next 3 runs preview, and saved schedule list.
- Sidecar Results Waiting (`emad-project/018-scheduled-skills/verification/04-ac04-gate/02-results-waiting.png`): shows `Results (1)` unread indicator, `waiting` status, and `Review` button before Approve is clicked.
- Approval Gate & Completion (`emad-project/018-scheduled-skills/verification/04-ac04-gate/03-approval-card.png`, `04-results-done.png`): confirms Approve unblocks execution and transitions the run to `done`.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit & formal tests: 7 Vitest suites (18 tests) passed including DST recurrence tests and the 500-form seeded V5 migration property test (`schedule-migration.test.ts` + broken non-idempotent variant log).
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-schedule.test.ts`): passed in 12.3s, proving `chrome.alarms` creation, zero post-gate HTTP action hits while awaiting approval, Results Review recovery, and final `done` transition.
- Evidence integrity: all 7 AC verification folders (`01`..`07`) signed via `tools/evidence.py`.

## How to check it yourself
1. Open Options `#tasks` (`Schedules`), pick a skill, select `Weekdays` at `08:30`, verify Next 3 runs, and click `Create schedule` (try entering `< 15` minutes under Interval to verify the inline block).
2. Click `Run now` on a schedule containing an Approval step, open Sidecar `More options -> Tasks & Agents -> Results`, click `Review`, and approve it.
3. Run `cd ROVAI && npx playwright test tests/integration/skills-schedule.test.ts --reporter=list`.

## Security
- Scheduled approval gates never auto-approve (`workflow.ts` + `workflow-steps.ts`), halting background runs in `waiting` state until explicit human confirmation in Sidecar.
- Lock-screen desktop notifications strip markup and cap summaries to ≤80 characters without exposing raw page text.
- Minimum interval enforcement (`>= 15 min`), max-2 concurrent run queue, and 3-failure auto-pause protect against runaway loops or background token exhaustion.

## Not verified / risks
- Long-duration wall-clock sleep across physical OS suspend cannot be awaited in CI and is simulated via `detectMissedSchedules(threeDaysLater)` and Service Worker `chrome.alarms` evaluation in Chromium.
