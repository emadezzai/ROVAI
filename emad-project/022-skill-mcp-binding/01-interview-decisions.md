# 022 skill-mcp-binding — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: skills that act in work tools (Linear, Slack, GitHub) through MCP, safely.
2. Core problem: skills can't declare or check MCP dependencies, and write calls run unconfirmed.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Confirmation as key-value fields, no raw JSON | — | CONFIRMED | §5 | — |
| D-02 | Tool scoping | — | Declared tools only during skill turns | Least privilege; author must list tools | CONFIRMED | §6 R1 | AC-02 |
| D-03 | Unknown tool class | — | Treated as write | Safe default | CONFIRMED | §6 R2 | AC-03 |
| D-04 | Pre-approval scope | — | Per skill + tool | Narrow; no global "always allow" | CONFIRMED | §6 R2 | AC-04 |
| D-05 | Read/write auto-detection from MCP annotations | — | Use `readOnlyHint` when present as default, author can override | Depends on server quality | CONFIRMED | §6 | — |
