# 021 skill-import-share — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: share skills across a team and install community skills safely.
2. Core problem: import is raw JSON written straight to storage, with no review of what the skill can do.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Review dialog written as consequences, not permission codes | — | CONFIRMED | §5 | — |
| D-02 | Format | — | SKILL.md folder / .zip; legacy JSON still accepted | Interoperable; 019 dependency | CONFIRMED | §2 | AC-01 |
| D-03 | Trust model | — | Review gate + agent-invocation off until first manual run | Prevents a malicious description hijacking agent choice | CONFIRMED | §6 R1,R2 | AC-03 |
| D-04 | Hosted share links | — | Out | No backend; files and team folder cover it | CONFIRMED | §2 | — |
| D-05 | Enterprise policy control | — | `chrome.storage.managed` key | Standard for managed Chrome fleets | CONFIRMED | §6 R6 | AC-07 |
| D-06 | Skill signing | — | Out | Revisit if a marketplace appears | CONFIRMED | §2 | — |
