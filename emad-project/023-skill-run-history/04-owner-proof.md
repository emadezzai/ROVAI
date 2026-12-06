# 023 skill-run-history — Owner Proof

Status: READY

## What you asked for
Track every skill execution across all launch triggers (`slash`, `agent`, `schedule`, `menu`, `omnibox`, `inline`, `ntp`, `shortcut`), show aggregate run stats and step/trace details in Options, automatically snapshot immutable skill versions with side-by-side comparison and non-destructive restore, prune runs/traces after 90 days or 200 entries, and provide an Options Privacy switch.

## What changed
- Extended `ROVAI/src/background/skills/runs.ts` and shared `ROVAI/src/shared/skills/runs-view.ts` with multi-trigger attribution (`ask.ts`, `workflow.ts`, `runtime.ts`, `launch.ts`), 2 KB `outputPreview` caps, `runStats`, `getRunDetail` trace joining, 90-day / 200-per-skill retention with orphan trace deletion, and `skills.runHistory` minimal-record mode.
- Bumped IndexedDB to `DB_VERSION = 6` adding `skillVersions` and implemented `ROVAI/src/shared/skills/versions.ts` with SHA-256 bundle file hashes, 50-version retention preserving `v1`, `compareVersions`, and non-destructive `restoreVersion` hooked into `saveSkill()` (`registry.ts`, `install.ts`).
- Built `SkillRuns.tsx`, `SkillVersions.tsx`, and `skillDetailTypes.ts` wired as `Runs` and `Versions` tabs inside `SkillDetail.tsx`, wired `RUNS_LIST` / `RUN_DETAIL` / `VERSIONS_LIST` / `VERSION_RESTORE` IPC handlers (`handlers/settings.ts`), and added `Skill Run History & Details` toggle in Options `Privacy.tsx`.

## See it yourself
- Options Runs Tab (`emad-project/023-skill-run-history/verification/01-ac01-runs/screenshot.png`): shows 3 runs triggered via schedule, agent, and slash, 100.0% success strip, and monospace duration/timestamp columns.
- Failed Run Detail (`emad-project/023-skill-run-history/verification/02-ac02-detail/02-run-detail-failed.png`): shows `0.0% success`, red step error `#missing-el`, inputs, and trace count.
- Versions Diff & Restore (`emad-project/023-skill-run-history/verification/04-ac04-compare/03-versions-compare.png`, `04-versions-restored.png`): shows field/instruction diff and non-destructive `v3 restore` from `v1`.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit & component tests: 10 Vitest suites (35 tests) passed including 90-day/200-run trace pruning, privacy stripping, `80.0%` stats math, 50-version cap preserving `v1`, SHA-256 file diff, and Runs/Versions UI rendering.
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-history.test.ts`): passed in 9.8s exercising live slash, agent `use_skill`, schedule, failing workflow detail, version compare/restore, and Privacy off minimization.
- Evidence integrity: all 7 AC verification folders (`01`..`07`) signed via `tools/evidence.py`.

## How to check it yourself
1. Run any skill via `/slug`, let the agent pick it automatically, or run a schedule; open Options `#skills` -> select the skill -> open `Runs` and click any row for details.
2. Edit and save the skill twice, open `Versions` to diff any two snapshots, and click `Restore v1`.
3. Toggle `Skill Run History & Details` off in Options `#privacy` (`Privacy.tsx`), re-run `/slug`, and confirm only minimal status metadata is stored.

## Security
- Page HTML/text is never persisted in `skillRuns`; `outputPreview` is bounded to 2 KB.
- Disabling `skills.runHistory` in Privacy omits `inputs`, `outputPreview`, `taskIds`, `conversationId`, `usage`, `summary`, and `error` at both `recordRun` and `finishRun`.
- 90-day and 200-per-skill pruning removes both expired runs and orphaned trace records from IndexedDB and `chrome.storage.local`.

## Not verified / risks
- Long-term wall-clock 90-day expiration is verified via backdated timestamps (`Date.now() - 95 days`) in `skill-runs-store.test.ts` rather than waiting 90 real days.
