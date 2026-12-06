# 019 skill-bundles — Task Cards

Requires 014 DONE. `python3 tools/emad.py enter action 019-skill-bundles`. Branch `skills/019-skill-bundles`. Commit after every card.

- [x] T-01 Store + files API + frontmatter (foundation); depends on: 014; references: D-02, D-03, D-04, AC-03, AC-05.
  - Implementation: `ROVAI/src/shared/storage/idb.ts` (`skillFiles`, `DB_VERSION=4`, `skillId` index, `idbDeleteByIndex`); new `ROVAI/src/shared/skills/files.ts`, `ROVAI/src/shared/skills/frontmatter.ts`; `Skill.files` schema; `deleteSkill` cascades.
  - Test: create `ROVAI/tests/unit/skills-files.test.ts` (limits, path rules, upgrade keeps data, cascade) and `ROVAI/tests/unit/skills-frontmatter.test.ts` (round trip, folded lines).
  - Verify: V4 unit + interrogate (upload + traversal) → `verification/03-ac03-upload/`, `verification/05-ac05-traversal/`.

- [x] T-02 Runtime file index + `read_skill_file`; depends on: T-01; references: AC-01, AC-02, AC-05.
  - Implementation: `ROVAI/src/background/skills/runtime.ts` (`use()` file index, `read_skill_file` def + handler, scoping); `background/agent/executor.ts` & `ask.ts` dispatch; `sidecar/components/AgentActivity.tsx` label for the tool.
  - Test: update `ROVAI/tests/unit/skills-catalog.test.ts`; create `ROVAI/tests/integration/skills-bundle.test.ts`.
  - Verify: V4 + `emad-verify-agent-loop` → `verification/01-ac01-read-file/`, `verification/02-ac02-tool-scope/`.

- [x] T-03 Files tab UI; depends on: T-01; references: D-01, AC-03, AC-04.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillFiles.tsx` (tree, editor, drop zone, result table, meter, broken-ref banner, states) in `SkillDetail.tsx` & `SkillsPage.tsx`.
  - Test: create `ROVAI/tests/unit/skill-files-tab.test.tsx`.
  - Verify: V3 live + IDB snapshots → `verification/04-ac04-broken-ref/`.

- [x] T-04 Folder sync for bundles; depends on: T-01; references: AC-06.
  - Implementation: `ROVAI/src/shared/sync/folder.ts` skills section → folders (`skills/<slug>/SKILL.md` + files); read legacy JSON.
  - Test: create `ROVAI/tests/unit/skills-sync.test.ts` (mock directory handles).
  - Verify: V3 → `verification/06-ac06-sync/`.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full `emad-03-action` chain incl. security gate; `03-verification-report.md`; `python3 tools/emad.py finish 019-skill-bundles` READY; `04-owner-proof.md`. No push without "Okay, push".
