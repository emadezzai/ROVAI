# 012 lint-ci-baseline — Task Cards

Read first: spine, `02-architecture.md`. `python3 tools/emad.py enter action 012-lint-ci-baseline`.

- [x] T-01 CI workflow + config test (foundation); depends on: none; references: D-01, D-02, D-04, AC-01.
  - Location: new `.github/workflows/ci.yml` (repo root) per arch §4; verify `tools/security_gate.py` behavior without gitleaks first.
  - Test: create `ROVAI/tests/unit/ci-config.test.ts` (read `../.github/workflows/ci.yml` as text; assert steps order typecheck→lint→build→test:unit, `contents: read`, node 20). Avoid adding a YAML dependency — string/regex assertions are enough.
  - Verify: V2. Evidence: `python3 tools/evidence.py run --dir emad-project/012-lint-ci-baseline/verification/01-ac01-ci -- "cd ROVAI && npm ci && npm run typecheck && npm run lint && npm run build && npm run test:unit"`; red run on scratch branch saved as `--name red`.

- [x] T-02 Strict `any` in src; depends on: T-01 (and preferably 004–008 merged); references: D-03, AC-02.
  - Implementation: fix every `no-explicit-any` under `ROVAI/src/` (list via `npx eslint src -f json`), starting with `ROVAI/src/shared/llm/stream.ts`. Then set `.eslintrc.cjs` root rule to `error`, add `tests/**` override `warn`, set `--max-warnings` in `ROVAI/package.json` to the tests-only count.
  - Test: extend `ROVAI/tests/unit/lint-boundaries.test.ts` (planted `any` in `src/x.ts` → error; in `tests/x.ts` → warning). Run `npm run typecheck && npm test`.
  - Verify: V2. Evidence: `verification/02-ac02-strict-src/run.log`.

- [x] T-03 Env docs + Dependabot; depends on: none; references: D-05, D-06, AC-03, AC-04.
  - Location: `ROVAI/.env.example`; new `.github/dependabot.yml`.
  - Test: create `ROVAI/tests/unit/env-example.test.ts` (scan `process.env.[A-Z_]+` in `ROVAI/src`, `ROVAI/scripts`, `ROVAI/tests`) and add dependabot assertions to `ci-config.test.ts`.
  - Verify: V1. Evidence: `verification/03-ac03-env/`, `verification/04-ac04-dependabot/`.

- [x] T-04 Docs refresh; depends on: T-01..T-03.
  - Implementation: re-run `python3 tools/project_scan.py` to regenerate `emad-project/ARCHITECTURE-HEALTH.md` (CI now PASS); add "CI mirror" block to `.agents/skills/emad-verify-rovai/SKILL.md`; update lint line in `emad-project/CODEBASE-MAP.md` §4.

- [x] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: emad-03-action chain; `tools/emad.py finish 012-lint-ci-baseline` READY; `04-owner-proof.md` explains the first real GitHub run happens after the owner says "Okay, push" and must be checked green then.
