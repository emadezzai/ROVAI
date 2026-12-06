# 015 skill-workflow-steps — Task Cards

Requires 014 and 022 DONE. `python3 tools/emad.py enter action 015-skill-workflow-steps`. Branch `skills/015-skill-workflow-steps`. Commit after every card.

- [x] T-01 Schema + save rules (foundation); depends on: 014, 022; references: D-04, D-06, AC-05, AC-06.
  - Implementation: `StepSchema`, `kind:'workflow'` in `ROVAI/src/shared/skills/schema.ts`; save rules (unknown var, auto approval insertion, logging) in `shared/skills/registry.ts`; new `ROVAI/src/shared/skills/template.ts` (`renderStep`, var scan).
  - Test: create `ROVAI/tests/unit/skills-workflow-schema.test.ts`.
  - Verify: V4 + interrogate → `verification/05-ac05-unknown-var/`, `verification/06-ac06-auto-gate/`.

- [x] T-02 Runner; depends on: T-01; references: D-02, D-03, AC-01, AC-02, AC-04, AC-07.
  - Implementation: new `ROVAI/src/background/skills/workflow.ts` (arch §4); `MSG.SKILL_RUN_STATE`; `runtime.startSkillTask` routes `kind==='workflow'`; `ask.ts` routes slash workflow skills to the runner; interrupted handling via `background/recovery.ts`.
  - Test: create `ROVAI/tests/unit/skills-workflow-runner.test.ts` (order, policies, approval block, stop, depth, var substitution).
  - Verify: V3 unit.

- [x] T-03 Run view; depends on: T-02; references: AC-01, AC-02, AC-04, AC-07.
  - Implementation: new `ROVAI/src/sidecar/components/SkillRunView.tsx` (+ store slice `runs` in `sidecar/state/store.ts`); pause/stop wiring to runner; failure actions (Let agent find it → policy `agent` retry, Show me → recorder single-step, Retry).
  - Test: create `ROVAI/tests/unit/skill-run-view.test.tsx`; create `ROVAI/tests/fixtures/pages/invoices.html`; create `ROVAI/tests/integration/skills-workflow.test.ts`.
  - Verify: V3 live → `verification/01-ac01-run-order/`, `verification/02-ac02-approval/`, `verification/04-ac04-drift/`, `verification/07-ac07-stop/`.

- [x] T-04 Recorder; depends on: T-01; references: D-05, AC-03.
  - Implementation: new `ROVAI/src/content/recorder.ts`, `ROVAI/src/content/selector.ts`, `ROVAI/src/background/skills/recorder.ts`; `MSG.RECORDER_START/STOP/EVENT`; new `ROVAI/src/sidecar/components/RecorderPanel.tsx`; manifest: confirm `scripting` + `webNavigation` permissions exist (add if missing, note in owner proof).
  - Test: create `ROVAI/tests/unit/recorder-privacy.test.ts` (seeded property, 500 runs, broken variant) and `ROVAI/tests/unit/selector.test.ts`; extend `skills-workflow.test.ts` with recording on `form.html`.
  - Verify: V5 via `emad-formal-verification` → `verification/03-ac03-no-secrets/`.

- [x] T-05 Steps tab; depends on: T-01; references: D-01, AC-05, AC-06.
  - Implementation: new `ROVAI/src/options/sections/skills/SkillSteps.tsx` (table, editor, DnD + keyboard move, Record steps button opens recorder on last focused tab, Test run, states).
  - Test: create `ROVAI/tests/unit/skill-steps-tab.test.tsx`.
  - Verify: V3 live screenshot.

- [x] T-06 Quality gate & pre-push; depends on: T-01..T-05; references: all ACs.
  - Implementation: update `.agents/skills/emad-verify-rovai/SKILL.md` (fixture, recorder e2e); full `emad-03-action` chain incl. `emad-formal-verification` and security gate; `03-verification-report.md`; `python3 tools/emad.py finish 015-skill-workflow-steps` READY; `04-owner-proof.md`. No push without "Okay, push".
