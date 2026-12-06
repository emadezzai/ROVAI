# 016 site-scoped-skills — Owner Proof

Status: READY

## What you asked for
Scope skills to URL patterns so matching skills surface first in the agent catalog and `/` menu, suggest themselves (up to 2 rows with `Alt+1` / `Alt+2` launch) when opening an empty chat on a matching site, hide `siteOnly` skills off-site, support per-origin muting, and configure/test patterns cleanly in Options.

## What changed
- Added Chrome match pattern compiler (`matchesUrl`, `compilePattern`, `isHiddenOffSite`, `siteRank`, `siteSkills`) in `ROVAI/src/shared/skills/match.ts`, updated `schema.ts`, `builtins.ts`, and enforced pattern validation in `registry.ts`.
- Ranked matching skills first in `ROVAI/src/shared/skills/catalog.ts` and `ROVAI/src/sidecar/components/SlashMenu.tsx` ("This site" section), filtering `siteOnly` skills off-site.
- Added per-origin mute store (`ROVAI/src/shared/skills/muted.ts`), suggestion strip (`SkillSuggestions.tsx`), `Alt+1`/`Alt+2` launch shortcut, and tab URL resolution (`MessageInput.tsx`, `usePageContext.ts`, `App.tsx`).
- Built `ROVAI/src/options/sections/skills/SkillSites.tsx` inside `SkillDetail.tsx` with Include/Exclude rules, live debounced URL tester, "Use current site", validation focus, and unmute restore bar in `SkillsPage.tsx`.

## See it yourself
- Sidecar site suggestion strip on matching host: `verification/01-ac01-suggest/screenshot.png`
- Muted origin staying hidden after reload: `verification/04-ac04-mute/screenshot.png`

## The proof
- Typecheck, ESLint (`--max-warnings 178`), and Vite MV3 build exited 0.
- Vitest unit & component suite passed (`skills-match.test.ts` 11/11, `skills.test.ts` 10/10, `skills-catalog.test.ts` 7/7, `skill-suggestions.test.tsx` 1/1, `skills-settings.test.tsx` 2/2).
- Playwright Chromium MV3 E2E suite passed (`skills-site.test.ts` and `skills-agent-picks.test.ts`: 4/4 passed) against real IndexedDB storage, a live HTTP fixture server, and `fake-llm.ts`.

## How to check it yourself
1. Open `ROVAI` Options under Skills, create a skill with "Only these sites", add an include pattern, test matching and excluded URLs in "Test a URL", and save.
2. Open a matching site tab and the Sidecar on an empty chat to see "For [host]" suggestions (`Alt+1` launches immediately), `/` "This site" ranking, off-site filtering, and "Don't suggest on this site" persistence.

## Security
- Pre-push security scan (`tools/security_gate.py`) ran and passed (exit 0) across working tree and diffs; invalid URL patterns are rejected cleanly before IndexedDB write with inline validation errors.

## Not verified / risks
- Running the full 178-file Vitest unit directory in maximum parallelism still hits pre-existing `setTimeout(30)` timing noise in three unrelated unit files (`empty-state`, `error-boundary`, `step-indicator`); those three files pass deterministically in targeted runs.
