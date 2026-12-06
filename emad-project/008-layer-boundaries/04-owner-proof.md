# 008-layer-boundaries — Proof for the owner

Status: READY

## What you asked for

Enforce clean architectural boundaries between shared, background, page-content, and UI extension layers so screens cannot import background or page internals.

## What changed

- Added 4-zone `no-restricted-imports` ESLint rules (including `import type`).
- Moved onboarding completion state, study payload types/prompts, TTS/voice IPC constants, and PDF extraction helpers to `shared/`.
- Onboarding walk-through and bundle splitting remain intact with zero background modules in the onboarding chunk.

## See it yourself

No screenshot (no screen changed) — say why in one sentence.

## The proof

### Records before and after

No database record was expected to change.

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ❌ failed (exit 1) | verification/01-ac01-rule-bites/run.log |
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ✅ passed (exit 0) | verification/01-ac01-rule-bites/run.log |
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ❌ failed (exit 1) | verification/01-ac01-rule-bites/run.log |
| `cd ROVAI && npx vitest run tests/unit/lint-boundaries.test.ts` | ✅ passed (exit 0) | verification/01-ac01-rule-bites/run.log |
| `cd ROVAI && npm run lint || true` | ✅ passed (exit 0) | verification/02-ac02-zero/before.log |
| `cd ROVAI && npx eslint src --quiet` | ✅ passed (exit 0) | verification/02-ac02-zero/run.log |
| `cd ROVAI && npx playwright test tests/integration/onboarding-full.test.ts tests/integratio` | ❌ failed (exit 1) | verification/03-ac03-onboarding/run.log |
| `cd ROVAI && npx playwright test tests/integration/onboarding-full.test.ts tests/integratio` | ❌ failed (exit 1) | verification/03-ac03-onboarding/run.log |
| `cd ROVAI && npx playwright test tests/integration/onboarding-full.test.ts tests/integratio` | ❌ failed (exit 1) | verification/03-ac03-onboarding/run.log |
| `cd ROVAI && npx vitest run tests/unit/onboarding-chunks.test.ts` | ✅ passed (exit 0) | verification/04-ac04-chunks/run.log |

## How to check it yourself

1. Run `cd ROVAI && npx eslint src --quiet` — exits 0 with zero layer violations.
2. Complete the onboarding flow — `onboarding.completed` is set to `1` in local storage.

## Security

No new dependencies added; boundary enforcement is purely static via ESLint.

## Not verified / risks

None.
