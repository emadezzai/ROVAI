# 017 skill-launch-surfaces — Owner Proof

Status: READY

## What you asked for
Expose one unified launch pipeline so user skills run directly from right-click context menus, address bar omnibox commands, global shortcut slots 1..3, inline text selection toolbars, and pinned pills on the New Tab Page, with cap warnings and surface configuration in Options.

## What changed
- Added shared `launchSkill()` (`ROVAI/src/background/skills/launch.ts`), `ROVAI/src/background/handlers/skills.ts`, `MSG.SKILL_LAUNCH` / `MSG.SKILLS_CHANGED` (`shared/ipc/types.ts` and `trust.ts`), `surfaces` schema/caps (`schema.ts`, `registry.ts`, `surfaces.ts`, `builtins.ts`), and `QUICK_ASK` skill forwarding in `useStreamEvents.ts`.
- Upgraded right-click context menus (`context-menu.ts`) with parent "ROVAI" menu, dynamic skill sub-entries, and 500ms debounced rebuilds; wired omnibox `/slug` autocomplete/launch and `skill-slot-1..3` commands in `sw.ts` and `manifest.json`.
- Upgraded inline selection popover (`inline/actions.ts`, `inline/popover.ts`, `inline/inline.ts`), added `PinnedSkills` to NTP (`SearchBox.tsx`), and added the `"Launch from"` editor (`SkillSurfaces.tsx`) inside `SkillDetail.tsx` and `SkillsPage.tsx`.

## See it yourself
- Sidecar skill launch result: `verification/01-ac01-context-menu/screenshot.png`
- Webpage inline selection toolbar with pinned skills: `verification/02-ac02-omnibox/screenshot.png`
- Options 4-inline cap warning: `verification/03-ac03-toolbar-cap/screenshot.png`
- NTP pinned skill pills row: `verification/04-ac04-slot/screenshot.png`

## The proof
- TypeScript typecheck, ESLint (`--max-warnings 178`), and Vite MV3 build exited 0.
- Vitest passed across `skills-launch.test.ts` (3), `context-menu.test.ts` (3), `pinned-skills.test.tsx` (1), `skills-settings.test.tsx` (2), `router.test.ts` (8), `manifest.test.ts` (11), `actions-dispatch.test.ts` (3), and `search-box.test.tsx` (3).
- Playwright Chromium MV3 E2E passed (`skills-launch.test.ts`, `skills-site.test.ts`, `skills-agent-picks.test.ts`: 5/5 passed), exercising Options cap blocking, live `chrome.commands` slot registration, webpage inline popover rendering, NTP pill click launch, and Sidecar system-prompt execution.

## How to check it yourself
1. Open Options under Skills, expand `"Launch from"`, toggle context menu contexts, inline toolbar, NTP pill, or Shortcut Slot 1..3 (observing the 4-inline cap block).
2. Open a webpage to select text and launch via inline popover or right-click under `"ROVAI"`, open a New Tab to click a pinned skill pill, or type `rovai /explain` in the address bar.

## Security
- `tools/security_gate.py` passed (exit 0); `SKILL_LAUNCH` content-script IPC messages are validated by strict Zod discriminated schemas in `trust.ts` plus sender-ID verification, Omnibox XML descriptions escape user strings via `xmlEscape`, and restricted browser URLs return `"Can't run here"`.

## Not verified / risks
- Chrome OS-level native UI clicks on the browser context-menu popup and global OS hotkey presses cannot be synthetically driven in headless Chromium; their background dispatchers, manifest command registration, and full IPC launch pipeline are covered via unit tests plus live extension SW/page verification.
