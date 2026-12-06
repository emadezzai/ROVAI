# 016 site-scoped-skills — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: the right skills appear on the right sites without searching.
2. Core problem: skills have no idea which page they belong to.
3. Scope: Small.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Small | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Kit rules UI-01..10; suggestions are plain rows, not chips or popups | — | CONFIRMED | §5 | — |
| D-02 | Pattern syntax | — | Chrome match patterns | Known syntax, validated by Chrome rules; tester removes guesswork | CONFIRMED | §6 R1 | AC-05 |
| D-03 | Auto-run on page load | — | No; suggest only | Auto-run is intrusive and a safety risk | CONFIRMED | §2 | — |
| D-04 | Suggestion count | — | ≤2, new chat only | More becomes noise | CONFIRMED | §6 R3 | AC-01 |
| D-05 | DOM-based triggers | — | Out | Needs a content script per page; revisit with usage data | CONFIRMED | §2 | — |

## Glossary
- Site skill: a skill with at least one include pattern.
- Muted origin: an origin where suggestions are turned off by the user.
