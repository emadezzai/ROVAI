# 012 lint-ci-baseline — Verification Plan

Status: CONFIRMED
Project config: `emad-project/PROJECT.md`
Environment: development (local); GitHub run only after owner "Okay, push"
- UI impact: NO — CI/lint/config only

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R1 | V2 | Run the workflow steps locally in order (or `act -j rovai` if installed) on head = green; on a scratch branch with a planted type error = red at typecheck; revert. Unit test parses `ci.yml` and asserts step order + `permissions.contents: read` | vitest + local run | verification/01-ac01-ci/run.log; verification/01-ac01-ci/red.log |
| AC-02 | R1 | V2 | `npx eslint src -f json` count of `no-explicit-any` = 0; planted `any` in src → error | vitest (`tests/unit/lint-boundaries.test.ts` extend) | verification/02-ac02-strict-src/run.log |
| AC-03 | R0 | V1 | Unit test greps `process.env.X` under `ROVAI/src ROVAI/scripts ROVAI/tests` and asserts each name in `.env.example` | vitest | verification/03-ac03-env/run.log |
| AC-04 | R0 | V1 | Unit test parses `.github/dependabot.yml` (yaml via simple parser or `js-yaml` if already a dep — else JSON-schema-free key assertions) | vitest | verification/04-ac04-dependabot/run.log |

## Risk Rationale
- AC-01/02 → R1: tooling with clear seams (D-01, D-03, D-04).
- AC-03/04 → R0: config/docs (D-05, D-06).

## Side Gates
| AC | Gate | Detail |
|---|---|---|
| AC-02 | regression | `npm test` + `npm run build` green after `any` removal |
| AC-01 | perf | local wall-time of the 5 steps recorded |

## Verification Infrastructure Lifecycle
- Project verification skill: `.agents/skills/emad-verify-rovai/SKILL.md` (existing; T-04 adds "CI mirror" command block)

## Waivers
| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
