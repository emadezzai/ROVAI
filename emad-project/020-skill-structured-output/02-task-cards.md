# 020 skill-structured-output — Task Cards

Requires 014 and 015 DONE. `python3 tools/emad.py enter action 020-skill-structured-output`. Branch `skills/020-skill-structured-output`. Commit after every card.

- [x] T-01 Output module (foundation); depends on: 014, 015; references: D-02, D-03, AC-02, AC-04, AC-06.
  - Implementation: new `ROVAI/src/shared/skills/output.ts` (schema, JSON schema gen, validator, CSV, chainTargets); `output` field in `shared/skills/schema.ts`; save validation in `registry.ts`.
  - Test: create `ROVAI/tests/unit/skills-output.test.ts`.
  - Verify: V2/V3 → `verification/02-ac02-missing/`, `verification/04-ac04-csv/`, `verification/06-ac06-columns/`.

- [x] T-02 `skill_output` tool + repair loop + message part; depends on: T-01; references: D-03, AC-01, AC-03.
  - Implementation: `ROVAI/src/background/skills/runtime.ts` (tool def, handler, tries), `background/agent/executor.ts` dispatch, `MSG.SKILL_OUTPUT`, message part persistence (`shared/storage/conversations.ts`); 015 extract steps reuse validator in `background/skills/workflow.ts`.
  - Test: update `ROVAI/tests/unit/skills-catalog.test.ts`, `ROVAI/tests/unit/skills-workflow-runner.test.ts`; create `ROVAI/tests/integration/skills-output.test.ts`.
  - Verify: V3 + `emad-verify-agent-loop` → `verification/01-ac01-table/`, `verification/03-ac03-mismatch/`.

- [x] T-03 Table UI + chaining; depends on: T-02; references: D-04, AC-01, AC-02, AC-05.
  - Implementation: new `ROVAI/src/sidecar/components/SkillTable.tsx`; `Message.tsx` renders `skill-table`; Send to skill menu → `useSend`.
  - Test: create `ROVAI/tests/unit/skill-table.test.tsx`; extend `skills-output.test.ts` with chain.
  - Verify: V3 live → `verification/05-ac05-chain/`.

- [x] T-04 Output section in Options; depends on: T-01; references: D-02, AC-06.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillOutput.tsx`.
  - Test: update `ROVAI/tests/unit/skills-settings.test.tsx`.
  - Verify: V3 live screenshot.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full `emad-03-action` chain; `03-verification-report.md`; `python3 tools/emad.py finish 020-skill-structured-output` READY; `04-owner-proof.md`. No push without "Okay, push".
