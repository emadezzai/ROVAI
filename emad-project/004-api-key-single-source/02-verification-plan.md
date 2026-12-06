# 004 api-key-single-source — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development — Playwright temp profiles only (Constitution Art. I.5)
- UI impact: YES

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | E2E: save key in Options, close context, relaunch same userDataDir, ask in sidecar against fake LLM, assert answer + request carried key | emad-verify-rovai / emad-live-testing | verification/01-ac01-restart/run.log; verification/01-ac01-restart/screenshot.png; verification/01-ac01-restart/playwright-report.json; verification/01-ac01-restart/db-proof.json |
| AC-02 | R3 | V4 | E2E seed legacy `sync.settings.apiKey`, reload extension, snapshot sync+local before/after; interrogate: confirm no other code path re-writes sync | emad-verify-rovai + emad-interrogate | verification/02-ac02-sync-clean/db-proof.json; verification/02-ac02-sync-clean/run.log |
| AC-03 | R3 | V4 | Unit table test over 3 legacy layouts × run twice (red on old code first) + adversarial ciphertext-looking input | vitest + emad-interrogate | verification/03-ac03-migration/run.log |
| AC-04 | R2 | V3 | E2E Options shows `••••last4`; spy every IPC response for full key string | emad-live-testing | verification/04-ac04-masked/screenshot.png; verification/04-ac04-masked/run.log; verification/04-ac04-masked/playwright-report.json |
| AC-05 | R1 | V2 | Unit test greps `src/` for `llm.apiKey`, `keyManager`, `settings.apiKey` outside allowed file | vitest | verification/05-ac05-single-reader/run.log |
| AC-06 | R2 | V3 | E2E Remove → storage dump all 3 areas empty → sidecar ask shows configure-key message | emad-live-testing | verification/06-ac06-remove/screenshot.png; verification/06-ac06-remove/db-proof.json; verification/06-ac06-remove/run.log |

## Risk Rationale
- AC-01 → R2: user-facing persistence (D-01).
- AC-02 → R3: secret handling + data migration (D-02, D-05).
- AC-03 → R3: migration correctness.
- AC-04 → R2: UI + secret exposure boundary (D-06).
- AC-05 → R1: static structure.
- AC-06 → R2: storage mutation via UI.

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-01 | regression | `npm test` + `npx playwright test tests/integration/onboarding-key.test.ts tests/integration/options-save.test.ts` green before/after |
| AC-02 | environment | temp `userDataDir` under `/tmp/rovai-004-*`, never the owner profile |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing; T-06 adds fake-LLM note)
- Seed data: legacy layouts written via `sw.evaluate` in test setup
- Fake LLM: `ROVAI/tests/integration/fake-llm.ts` (created T-01)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
