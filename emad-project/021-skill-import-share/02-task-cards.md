# 021 skill-import-share — Task Cards

Requires 014, 019, 022 DONE. `python3 tools/emad.py enter action 021-skill-import-share`. Branch `skills/021-skill-import-share`. Commit after every card.

- [x] T-01 Package pipeline (foundation); depends on: 019, 022; references: D-02, AC-01, AC-02.
  - Implementation: `npm i fflate` in `ROVAI/`; new `ROVAI/src/shared/skills/package.ts`, `fetch-package.ts`, `capabilities.ts`; fixtures `ROVAI/tests/fixtures/skills/brand-copy-review/` + `.zip`.
  - Test: create `ROVAI/tests/unit/skills-package.test.ts` (sources, legacy JSON, zip bomb, https-only, credentials omit) and `ROVAI/tests/unit/skills-capabilities.test.ts`.
  - Verify: V4 + interrogate → `verification/02-ac02-capabilities/`.

- [x] T-02 Install + trust + clash; depends on: T-01; references: D-03, AC-03, AC-05.
  - Implementation: `installPackage`, `declaredInvocation` flip on first manual run (hook in `background/skills/runtime.ts` on `by:'user'`), clash handling in `shared/skills/registry.ts`.
  - Test: update `ROVAI/tests/unit/skills-catalog.test.ts`; create `ROVAI/tests/unit/skills-install.test.ts`.
  - Verify: V4 + snapshots → `verification/03-ac03-trust/`, `verification/05-ac05-clash/`.

- [x] T-03 Import / Review / Share UI; depends on: T-02; references: D-01, AC-01, AC-05.
  - Implementation: new `ROVAI/src/options/sections/skills/ImportDialog.tsx`, `ReviewDialog.tsx`; share menu in `SkillList.tsx` (Export .zip, Copy SKILL.md, Save to team folder when sync is configured); remove old JSON-only buttons.
  - Test: create `ROVAI/tests/unit/skill-import-dialog.test.tsx`; create `ROVAI/tests/integration/skills-import.test.ts`.
  - Verify: V3 live → `verification/01-ac01-url-import/`.

- [x] T-04 Updates + diff; depends on: T-02; references: AC-04.
  - Implementation: new `ROVAI/src/shared/skills/diff.ts`; `checkUpdates()`; new `ROVAI/src/options/sections/skills/UpdateCard.tsx`.
  - Test: create `ROVAI/tests/unit/skills-diff.test.ts`; extend `skills-import.test.ts` with update fixture.
  - Verify: V4 → `verification/04-ac04-update/`.

- [x] T-05 Folder-sync gate + managed policy; depends on: T-01; references: D-05, AC-06, AC-07.
  - Implementation: `ROVAI/src/shared/sync/folder.ts` pendingReview path; Pending review tab; new `ROVAI/src/managed_schema.json` + manifest `storage.managed_schema`; locked state in ImportDialog.
  - Test: update `ROVAI/tests/unit/skills-sync.test.ts` (from 019); create `ROVAI/tests/unit/skills-policy.test.ts`.
  - Verify: V4 → `verification/06-ac06-sync-gate/`, `verification/07-ac07-policy/`.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: full `emad-03-action` chain incl. security gate + dependency review of `fflate`; `03-verification-report.md`; `python3 tools/emad.py finish 021-skill-import-share` READY; `04-owner-proof.md` (mention new dependency). No push without "Okay, push".
