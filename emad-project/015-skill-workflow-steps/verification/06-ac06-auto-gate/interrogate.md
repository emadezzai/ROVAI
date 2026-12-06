# Interrogation Brief — 015 AC-06: Auto-Gate Evasion via Step Instructions

- Target check: Could an author or imported workflow sneak a mutating action (`submit`, `send`, `pay`, `buy`, `delete`, `remove`, `place order`, `form`, `button[type=submit]`) past save-time approval insertion?
- Verification basis:
  1. `prepareSavedWorkflowSteps()` (`shared/skills/template.ts`, invoked inside `saveSkill()`) inspects selector tag hints (`form|button[type=submit]`), `target.label`, AND `step.instruction` against word-boundary regex `\b(submit|send|pay|buy|delete|remove|place order)\b/i`.
  2. Whenever matched, an explicit `{ type: 'approval', onFail: 'stop' }` step is inserted immediately prior unless `step.noApproval === true` (which logs a `console.warn` audit message).
  3. Asserted in `tests/unit/skills-workflow-schema.test.ts` and persisted draft E2E in `skills-workflow.test.ts` (`form` submit step gained an inserted `approval` gate).
- Verdict: PASS — destructive `act` steps cannot bypass approval insertion silently.
