# 012 lint-ci-baseline — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: every change is checked automatically before it reaches GitHub main.
2. Core problem: no CI; lint ceiling was raised to match the warning count (247, all `no-explicit-any`: 74 in `src/`, 173 in `tests/`), so it no longer prevents anything; env vars undocumented.
3. Scope: Small.

## Verified baseline (2026-11-24)
`npm run lint` → 0 errors, 247 warnings (ceiling 247). `npm run typecheck` → pass. `.github/` absent. Stale claim "1 error" in `emad-project/CODEBASE-MAP.md` §4.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Small | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | CI provider | — | GitHub Actions `.github/workflows/ci.yml`: install, typecheck, lint, test, build on PR + push to main | Repo is on GitHub | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-02 | Playwright e2e in CI | — | No (extension needs headed Chrome); stays local gate | Keeps CI fast/stable | CONFIRMED (assumption accepted) | §2 | — |
| D-03 | `any` policy | — | `src/`: fix 74, rule `error`; `tests/`: stays `warn`, ceiling = 173 and only goes down | Production types strict, tests pragmatic | CONFIRMED (assumption accepted) | §5 | AC-02 |
| D-04 | Security gate in CI | — | Run `tools/security_gate.py` in CI too | Same gate as pre-push | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-05 | Dependabot | — | `.github/dependabot.yml` npm weekly, grouped minor/patch | Low noise | CONFIRMED (assumption accepted) | §3 | AC-04 |
| D-06 | Env docs | — | `.env.example` lists every var used (names only) | Constitution Art. I.1 | CONFIRMED (assumption accepted) | §3 | AC-03 |
