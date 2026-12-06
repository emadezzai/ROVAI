# 012 lint-ci-baseline — feature design

- Feature ID: 012 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- UI impact: NO
- Reverse required: NO

## 1. Current Baseline (verified)
- `ROVAI/package.json` `"lint": "eslint src/ tests/ --max-warnings 247"`; current count 247 (all `@typescript-eslint/no-explicit-any`).
- Top `src` offenders: `ROVAI/src/shared/llm/stream.ts` (8), `ROVAI/src/background/capture/page-structure.ts` (6), `ROVAI/src/background/tools/browser-act.ts` (6), `ROVAI/src/sidecar/lib/pageTranslate.ts` (5, removed by 005).
- Rules: `ROVAI/.eslintrc.cjs:19-23`.
- No `.github/` directory. Undocumented env vars listed in `emad-project/ARCHITECTURE-HEALTH.md`.

## 2. Scope
In: CI workflow, `any` cleanup in `src/`, split lint config src/tests, dependabot, `.env.example`.
Out: e2e in CI (D-02), Sentry/structured logging (separate decision, needs paid-service ADR per Constitution Art. III.1).

## 3. Target shape
```mermaid
flowchart LR
  PR[push / PR] --> J[ci.yml job: node 20]
  J --> I[npm ci] --> TC[typecheck] --> L[lint] --> T[vitest] --> B[build] --> S[security_gate.py]
  S --> G{all green?}
  G -- no --> X[PR blocked]
```

## 4. States
| State | Visible to owner | Recovery |
|---|---|---|
| Green | ✓ on PR | merge |
| Red | ✗ with failing step name | fix + push |
| Dependabot PR | weekly grouped PR | review/merge |

## 5. Rules
- R1: `src/**`: `no-explicit-any: error`. `tests/**`: `warn`, `--max-warnings` = current tests count, lowered whenever count drops (D-03).
- R2: CI runs the same npm scripts as local (`PROJECT.md` commands) — no CI-only logic.
- R3: No secrets needed by CI (unit tests use injected fake key, see 004 D-07).

## 6. Acceptance Criteria
AC-01: CI catches breakage — Given the workflow, When a commit introduces a type error, Then the CI job fails at `typecheck` (proved locally with `act` or by running the job script; real GitHub run after owner-approved push). [R1 · V2]
AC-02: Strict src — Given `src/`, When lint runs, Then 0 `no-explicit-any` in `src/` and the rule is `error`. [R1 · V2]
AC-03: Env documented — Given the repo, When the env scan runs, Then every used var appears in `ROVAI/.env.example`. [R0 · V1]
AC-04: Dependabot config valid — Given `.github/dependabot.yml`, When validated against schema, Then it parses with npm ecosystem, weekly. [R0 · V1]

## 7. Non-functional
- CI wall time ≤6 min. Free GitHub Actions minutes only.

## 8. Owner Summary
GitHub will automatically check every change (types, style, tests, build, secret scan) and show a red ✗ if something broke. Production code stops using loose "any" types. Proof: a deliberately broken commit failing the check, then passing after fix.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01, D-04 | §3 | AC-01 | R1 | V2 |
| D-03 | §5 R1 | AC-02 | R1 | V2 |
| D-06 | §3 | AC-03 | R0 | V1 |
| D-05 | §3 | AC-04 | R0 | V1 |
