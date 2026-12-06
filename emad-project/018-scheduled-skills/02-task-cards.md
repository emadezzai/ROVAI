# 018 scheduled-skills — Task Cards

Requires 014, 015, 022 DONE. `python3 tools/emad.py enter action 018-scheduled-skills`. Branch `skills/018-scheduled-skills`. Commit after every card.

- [x] T-01 Recurrence + v2 model + migration (foundation); depends on: 015; references: D-05, AC-01, AC-05, AC-07.
  - Implementation: new `ROVAI/src/shared/schedules/recurrence.ts`; v2 types, `migrateV1`, `saveSchedule` validation in `ROVAI/src/background/scheduled-tasks.ts`; call migration at SW start (`background/sw.ts`).
  - Test: create `ROVAI/tests/unit/schedule-recurrence.test.ts` (DST table); create `ROVAI/tests/unit/schedule-migration.test.ts` (seeded property 500 runs + broken variant); update `ROVAI/tests/unit/scheduled-tasks.test.ts`.
  - Verify: V5 via `emad-formal-verification` → `verification/05-ac05-migration/`.

- [x] T-02 Runs store + recordRun; depends on: T-01; references: AC-03.
  - Implementation: `ROVAI/src/shared/storage/idb.ts` `skillRuns` + version bump; new `ROVAI/src/background/skills/runs.ts`; hooks in `background/skills/runtime.ts` (AD-20).
  - Test: create `ROVAI/tests/unit/skill-runs-store.test.ts` (upgrade keeps data, indexes, cap per schedule).
  - Verify: V2.

- [x] T-03 Alarms, queue, missed, failure policy, execution; depends on: T-02; references: D-02, D-03, D-04, AC-02, AC-03, AC-04.
  - Implementation: one-shot alarms re-armed to `nextRunAt`; queue ≤2 (+ session persistence); `detectMissed()` at SW start; target tab/window handling; `runtime.startSkillTask` with `trigger:'schedule'`; approval → waiting + notify; auto-pause.
  - Test: update `ROVAI/tests/unit/scheduled-tasks.test.ts`; create `ROVAI/tests/integration/skills-schedule.test.ts`.
  - Verify: V4 + interrogate → `verification/02-ac02-missed/`, `verification/03-ac03-autopause/`, `verification/04-ac04-gate/`.

- [x] T-04 Notifications + Results inbox; depends on: T-03; references: D-01, AC-06.
  - Implementation: `ROVAI/src/background/notify.ts` (title/summary, click → Results); new `ROVAI/src/sidecar/components/ResultsView.tsx`; `TasksPanel.tsx` link.
  - Test: create `ROVAI/tests/unit/results-view.test.tsx`; update notify tests via `python3 tools/test_map.py for ROVAI/src/background/notify.ts`.
  - Verify: V3 live → `verification/06-ac06-notify/`.

- [x] T-05 Schedules settings page + agent tool args; depends on: T-01; references: AC-01, AC-07.
  - Implementation: `ROVAI/src/options/sections/Tasks.tsx` → `Schedules.tsx` (table, dialog with next 3 runs, states); `options/App.tsx` nav; `ROVAI/src/background/tools/schedule-task.ts` optional `skillSlug`/`at`/`days`.
  - Test: create `ROVAI/tests/unit/schedules-settings.test.tsx`; update tests mapped for `schedule-task.ts`.
  - Verify: V3 live + snapshots → `verification/01-ac01-create/`, `verification/07-ac07-min-interval/`.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: full `emad-03-action` chain incl. `emad-formal-verification`; `03-verification-report.md`; `python3 tools/emad.py finish 018-scheduled-skills` READY; `04-owner-proof.md`. No push without "Okay, push".
