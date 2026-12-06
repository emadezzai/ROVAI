# 021 skill-import-share — Owner Proof

Status: READY

## What you asked for
Let users import and share full skill packages (`.zip`, GitHub folder URLs, pasted `SKILL.md`, and local/legacy bundles) with pre-install capability inspection, a first-run trust gate, daily update diffing, slug collision resolution, pending-review folder sync gating, and an enterprise import lock.

## What changed
- Added pure-JS `fflate` dependency in `ROVAI/package.json` to power browser-safe `.zip` bundle parsing (with pre-inflate 2 MB + 20-file zip-bomb and path-traversal guards) and `.zip` export in `ROVAI/src/shared/skills/package.ts`.
- Built HTTPS-only (`credentials: 'omit'`) URL + GitHub folder tree fetcher and 1/day update checker (`fetch-package.ts`), line diff + capability delta helpers (`diff.ts`), and capability inspector (`capabilities.ts`).
- Implemented `installPackage` (`install.ts`) forcing imported skills to `invocation: 'user'` (preserving `declaredInvocation`) until `promoteTrustedSkillOnManualRun` runs on the first explicit `/slug` manual execution (`ask.ts`, `launch.ts`), plus `-2` copy or replace slug conflict resolution.
- Built Options `#skills` dialogs and cards (`ImportDialog.tsx`, `ReviewDialog.tsx`, `UpdateCard.tsx`, `PendingReviewList.tsx`, `useSkillsImportExport.ts`) and per-skill export controls (`Export .zip`, `Copy SKILL.md`, `Save to team folder`).
- Updated folder sync (`shared/sync/folder.ts`) to stage newly synced remote skills into `skills.pendingReview` + `pending:` IDB storage, and added `skills.importDisabled` enterprise policy schema in `ROVAI/src/managed_schema.json` + `public/managed_schema.json`.

## See it yourself
- Pre-install Review Modal (`emad-project/021-skill-import-share/verification/01-ac01-url-import/screenshot.png`): shows package slug, 4 attached files, source URL, and the Only you trust notice before installation.
- Update Card & Diff Review (`emad-project/021-skill-import-share/verification/04-ac04-update/02-update-card.png`, `03-update-diff-review.png`): highlights `+2 new capability(ies)`, crimson warnings for `browser_act` and `sheets-writer`, and monospace `+` / `-` frontmatter/instruction diffs.
- Slug Conflict & Final Copy (`emad-project/021-skill-import-share/verification/05-ac05-clash/04-slug-clash.png`, `05-skills-list-final.png`): lets users pick Save as a copy (`brand-copy-review-2`) or Replace existing skill and persists the result in IndexedDB.

## The proof
- Static & build: `npm run typecheck`, `npm run lint` (0 errors, 171 warnings), and `npm run build` exited 0.
- Unit & component tests: 8 Vitest suites (22 tests) passed (`skills-package.test.ts`, `skills-capabilities.test.ts`, `skills-install.test.ts`, `skills-diff.test.ts`, `skills-policy.test.ts`, `skills-sync.test.ts`, `skill-import-dialog.test.tsx`, `skills-catalog.test.ts`).
- Real Chromium MV3 E2E (`ROVAI/tests/integration/skills-import.test.ts`): passed in 7.3s exercising URL `.zip` import, v2 MCP escalation update diff, and `-2` copy clash resolution against a live local HTTP archive server.
- Evidence integrity: all 7 AC folders (`01`..`07`) signed via `tools/evidence.py`.

## How to check it yourself
1. Open Options `#skills` and click `Import` to paste `SKILL.md`, upload a `.zip` bundle, or fetch an HTTPS skill folder/archive URL.
2. Inspect capabilities in the Review dialog, click `Install skill`, and confirm the skill appears as `Only you` until run manually once via `/slug`.
3. Run `cd ROVAI && npx playwright test tests/integration/skills-import.test.ts --reporter=list`.

## Security
- External URL fetches reject non-HTTPS schemes and always send `credentials: 'omit'`.
- Zip decompression enforces pre-inflate header size checks, post-inflate 2 MB + 20-file limits, and normalized path-traversal blocking (`fflate` pure JS; no native bindings).
- Synced remote skills and `skills.importDisabled` policy prevent automatic skill activation without explicit user approval or when locked by Chrome managed storage.

## Not verified / risks
- Real GitHub REST API rate limits are mocked in Vitest (`fetch-package` GitHub tree unit tests) while live archive streaming runs over local HTTP in Chromium Playwright tests.
- Real Chrome GPO/MDM policy provisioning is simulated via `chrome.storage.managed` in Vitest (`skills-policy.test.ts`).
