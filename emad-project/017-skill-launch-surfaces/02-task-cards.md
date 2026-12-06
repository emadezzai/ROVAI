# 017 skill-launch-surfaces — Task Cards

Requires 014 DONE. `python3 tools/emad.py enter action 017-skill-launch-surfaces`. Branch `skills/017-skill-launch-surfaces`. Commit after every card.

- [x] T-01 `launchSkill` + schema + IPC (foundation); depends on: 014; references: AC-01, AC-05.
  - Implementation: new `ROVAI/src/background/skills/launch.ts`; `surfaces` schema + caps in `shared/skills/schema.ts` / `registry.ts` / `surfaces.ts`; `MSG.SKILL_LAUNCH`, `MSG.SKILLS_CHANGED` in `shared/ipc/types.ts` + `trust.ts`; broadcast `SKILLS_CHANGED` from registry save/delete; sidecar `QUICK_ASK` handler forwards `skillId` + `selection` + `attachments` into `useSend`.
  - Test: create `ROVAI/tests/unit/skills-launch.test.ts` (ctx kinds, restricted pages, sender trust); update `ROVAI/tests/unit/router.test.ts`.
  - Verify: V2 → `verification/05-ac05-restricted/run.log`.

- [x] T-02 Context menu; depends on: T-01; references: AC-01, AC-06.
  - Implementation: `ROVAI/src/background/context-menu.ts` `surfaceMenus`, parent "ROVAI" submenu, debounced rebuild on `SKILLS_CHANGED`.
  - Test: update `ROVAI/tests/unit/context-menu.test.ts`; create `ROVAI/tests/integration/skills-launch.test.ts` (context menu + IPC path).
  - Verify: V3 → `verification/01-ac01-context-menu/`, `verification/06-ac06-rebuild/`.

- [x] T-03 Omnibox + command slots; depends on: T-01; references: D-02, AC-02, AC-04.
  - Implementation: `ROVAI/src/background/sw.ts` omnibox `onInputChanged`/`onInputEntered` and `onCommand` slots; `ROVAI/src/manifest.json` commands `skill-slot-1..3`.
  - Test: extend `ROVAI/tests/unit/skills-launch.test.ts`; extend `skills-launch.test.ts` integration (`chrome.commands.getAll()`).
  - Verify: V3 → `verification/02-ac02-omnibox/`, `verification/04-ac04-slot/`.

- [x] T-04 Inline toolbar + NTP pinned; depends on: T-01; references: D-03, D-04, D-05, AC-03.
  - Implementation: `ROVAI/src/inline/actions.ts`, `inline/inline.ts`, `inline/popover.ts` (skills from order list, text labels, More…, Alt+Shift+1..4); new `ROVAI/src/ntp/components/PinnedSkills.tsx` in `SearchBox.tsx`.
  - Test: `ROVAI/tests/unit/actions-dispatch.test.ts`, `ROVAI/tests/unit/search-box.test.tsx`; create `ROVAI/tests/unit/pinned-skills.test.tsx`.
  - Verify: V3 live screenshots (selection toolbar, NTP row).

- [x] T-05 Options "Launch from"; depends on: T-01; references: AC-03, AC-04.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillSurfaces.tsx` in `SkillDetail.tsx`; `chrome.commands.getAll()` for keys; cap warnings; locked "no keys" state.
  - Test: update `ROVAI/tests/unit/skills-settings.test.tsx`.
  - Verify: V3 + storage `--expect unchanged` → `verification/03-ac03-toolbar-cap/`.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: full `emad-03-action` chain; `03-verification-report.md`; `python3 tools/emad.py finish 017-skill-launch-surfaces` READY; `04-owner-proof.md`. No push without "Okay, push".
