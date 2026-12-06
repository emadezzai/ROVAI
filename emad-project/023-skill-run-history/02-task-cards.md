# 023 skill-run-history — Task Cards

Requires 014, 015, 018 DONE. `python3 tools/emad.py enter action 023-skill-run-history`. Branch `skills/023-skill-run-history`. Commit after every card.

- [x] T-01 Runs for every trigger + retention + privacy (foundation); depends on: 018; references: D-02, D-03, AC-01, AC-06, AC-07.
  - Implementation: extend `ROVAI/src/background/skills/runs.ts` (fields, retention with trace pruning via `traces` store, privacy switch); call hooks from `background/skills/runtime.ts` for all triggers (014 attribution path, 015 runner, 017 launch); `skills.runHistory` toggle in `options/sections/Privacy` (locate with `python3 tools/test_map.py for` / grep).
  - Test: update `ROVAI/tests/unit/skill-runs-store.test.ts` (retention, privacy minimal record).
  - Verify: V4 + snapshots → `verification/06-ac06-privacy/`, `verification/07-ac07-retention/`.

- [x] T-02 Stats + detail API; depends on: T-01; references: AC-02, AC-03.
  - Implementation: `runStats`, `getRunDetail` (joins `traces` by taskIds); MSG `RUNS_LIST`, `RUN_DETAIL`.
  - Test: create `ROVAI/tests/unit/skill-run-stats.test.ts`.
  - Verify: V2 → `verification/03-ac03-stats/`.

- [x] T-03 Versions; depends on: T-01; references: D-04, AC-04, AC-05.
  - Implementation: `ROVAI/src/shared/storage/idb.ts` `skillVersions` + version bump; new `ROVAI/src/shared/skills/versions.ts`; `saveSkill` snapshots; MSG `VERSIONS_LIST`, `VERSION_RESTORE`.
  - Test: create `ROVAI/tests/unit/skill-versions.test.ts` (cap keeps v1, compare, restore creates new, file hashes).
  - Verify: V4 + interrogate → `verification/04-ac04-compare/`, `verification/05-ac05-restore/`.

- [x] T-04 Runs + Versions tabs; depends on: T-02, T-03; references: D-01, AC-01, AC-02, AC-04, AC-05.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillRuns.tsx`, `SkillVersions.tsx` in `SkillDetail.tsx` tabs; all states.
  - Test: create `ROVAI/tests/unit/skill-runs-tab.test.tsx`; create `ROVAI/tests/integration/skills-history.test.ts`.
  - Verify: V3 live → `verification/01-ac01-runs/`, `verification/02-ac02-detail/`.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full `emad-03-action` chain; `03-verification-report.md`; `python3 tools/emad.py finish 023-skill-run-history` READY; `04-owner-proof.md`. No push without "Okay, push".
