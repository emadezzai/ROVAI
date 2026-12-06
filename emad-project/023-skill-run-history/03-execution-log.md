# 023 skill-run-history — Execution Log

Status: DONE
Branch: `skills/023-skill-run-history`
Timesheet Span: `e135bd33-4e70-4e92-980f-730c7dc9c1a6`

## Cards Completed
- `T-01`: Extended `ROVAI/src/background/skills/runs.ts` & extracted `ROVAI/src/shared/skills/runs-view.ts` (preserving UI layer boundaries): all triggers (`slash`, `agent`, `schedule`, `menu`, `omnibox`, `inline`, `ntp`, `shortcut`, `surface`), `taskIds`, 2 KB `outputPreview` cap, `usage`, `version`, 90d / 200-per-skill retention with orphan trace pruning across IDB `traces` + `chrome.storage.local`, and `skills.runHistory` privacy switch in `ROVAI/src/options/sections/Privacy.tsx` (`Toggle.tsx` forwarding `data-testid`). Hooked `ask.ts`, `workflow.ts`, `runtime.ts`, and `launch.ts`.
- `T-02`: Implemented `runStats(runs)` (`succeeded / (succeeded + failed)`, median duration, 30-day failure buckets) and `getRunDetail(runId)` joining `traces`; wired `RUNS_LIST`, `RUN_DETAIL`, `VERSIONS_LIST`, `VERSION_RESTORE` in `ipc/types.ts` and `handlers/settings.ts`.
- `T-03`: Bumped IDB `DB_VERSION = 6` adding `skillVersions` (`id = skillId:version`, indexes `skillId`, `version`); implemented `ROVAI/src/shared/skills/versions.ts` with WebCrypto SHA-256 file hashes, 50-version cap preserving `v1`, `compareVersions`, `restoreVersion`, and automatic snapshotting inside `registry.ts` `saveSkill` & `install.ts`.
- `T-04`: Built `SkillRuns.tsx` and `SkillVersions.tsx`, extracted `skillDetailTypes.ts`, and integrated `Runs` + `Versions` tabs into `SkillDetail.tsx` and `SkillsPage.tsx`.
- `T-05`: Passed `tsc --noEmit`, `eslint` (0 errors, 171 warnings), `vite build`, all 10 Vitest suites (35/35 tests), Playwright `skills-history.test.ts` (9.8s), and captured all 7 `evidence.py` verification folders.
