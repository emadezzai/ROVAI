# 016 site-scoped-skills — Task Cards

Requires 014 DONE. `python3 tools/emad.py enter action 016-site-scoped-skills`. Branch `skills/016-site-scoped-skills`. Commit after every card.

- [x] T-01 Matcher + schema (foundation); depends on: 014; references: D-02, AC-02, AC-05.
  - Implementation: new `ROVAI/src/shared/skills/match.ts` (arch §4); schema fields (arch §5); `saveSkill` pattern validation in `shared/skills/registry.ts`.
  - Test: create `ROVAI/tests/unit/skills-match.test.ts` (Chrome spec examples table, exclude-wins, non-http URLs, invalid patterns with messages).
  - Verify: V2 → `verification/02-ac02-exclude/run.log`, `verification/05-ac05-pattern/run.log`.

- [x] T-02 Rank in slash + catalog; depends on: T-01; references: AC-01, AC-03.
  - Implementation: `SlashMenu.tsx` "This site" section via `siteSkills`; `background/skills/runtime.ts` pass `rank: siteRank` + drop siteOnly skills off-site; `ask.ts` passes `pageUrl` (already available).
  - Test: update `ROVAI/tests/unit/skills.test.ts`, `ROVAI/tests/unit/skills-catalog.test.ts`.
  - Verify: V2.

- [x] T-03 Suggestions + mute; depends on: T-02; references: D-04, AC-01, AC-04, AC-06.
  - Implementation: new `ROVAI/src/shared/skills/muted.ts`; new `ROVAI/src/sidecar/components/SkillSuggestions.tsx` mounted in composer/empty-chat strip (`MessageInput.tsx` + `App.tsx`); `⌥1/⌥2` handler in `MessageInput.tsx`; `?tabId=` / active non-extension fallback in `usePageContext.ts` + `App.tsx`.
  - Test: create `ROVAI/tests/unit/skill-suggestions.test.tsx`; create `ROVAI/tests/integration/skills-site.test.ts` (suggest, mute, siteOnly off-site).
  - Verify: V3 live + storage snapshot → `verification/01-ac01-suggest/`, `verification/04-ac04-mute/`.

- [x] T-04 Options "Where it applies"; depends on: T-01; references: D-02, AC-05.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillSites.tsx` in `SkillDetail.tsx`; Muted sites list in `SkillsPage.tsx`; all states.
  - Test: update `ROVAI/tests/unit/skills-settings.test.tsx` (tester result text, invalid pattern focus).
  - Verify: V3 live screenshot + IDB `--expect unchanged` → `verification/05-ac05-pattern/`.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full `emad-03-action` chain; `03-verification-report.md`; `python3 tools/emad.py finish 016-site-scoped-skills` READY; `04-owner-proof.md`. No push without "Okay, push".
