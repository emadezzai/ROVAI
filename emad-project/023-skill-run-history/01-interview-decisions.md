# 023 skill-run-history — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: know whether a skill works, why it failed, and undo a bad edit.
2. Core problem: runs are not recorded per skill and edits overwrite the only copy.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Stat strip, no KPI cards, status = dot + words | — | CONFIRMED | §5 | — |
| D-02 | Retention | — | 200 runs / 90 days per skill | Bounded IDB size | CONFIRMED | §6 R2 | AC-07 |
| D-03 | Privacy | — | History toggle; page content never stored | Enterprise data-handling expectation | CONFIRMED | §6 R3 | AC-06 |
| D-04 | Restore semantics | — | Restore = new version | Audit trail stays intact | CONFIRMED | §6 R5 | AC-05 |
| D-05 | Evals / test cases | — | Out for now | Build after run data shows common failures | CONFIRMED | §2 | — |
| D-06 | Show cost in currency | — | Tokens only | Prices vary per provider (013) | CONFIRMED | §2 | — |
