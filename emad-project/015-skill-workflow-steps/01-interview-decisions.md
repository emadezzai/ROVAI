# 015 skill-workflow-steps — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: save a multi-page browser task once and replay it, like Comet shortcuts that act, not just answer.
2. Core problem: a skill is one prompt; no order, no stopping points, no recording.
3. Scope: Large.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Kit rules UI-01..10 | — | CONFIRMED | §5 | — |
| D-02 | Deterministic replay or agent-guided? | — | Hybrid: steps fix order; each step is a bounded agent sub-task with the recorded target as a hint | Pure selector replay breaks on layout drift; pure agent is unpredictable | CONFIRMED | §6 R1,R6 | AC-01,AC-04 |
| D-03 | Branching / loops | — | Out; only "for each row" inside Act | YAGNI until real skills need it | CONFIRMED | §2 | — |
| D-04 | Auto-approval gates | — | Inserted before submit/purchase/delete/send | Safety default; user can remove (logged) | CONFIRMED | §6 R3 | AC-06 |
| D-05 | Sensitive fields in recording | — | Never captured | Non-negotiable privacy rule | CONFIRMED | §6 R4 | AC-03 |
| D-06 | Max steps | — | 30 | Long flows should be split into skills calling skills | CONFIRMED | §7 | — |
| D-07 | Step-level model choice | — | Not offered; skill-level model only | Simpler UI | CONFIRMED | — | — |

## Glossary
- Workflow skill: a skill with `kind: workflow` and ordered steps.
- Approval gate: a step that blocks until the user approves.
- Drift: the recorded target no longer exists on the page.
