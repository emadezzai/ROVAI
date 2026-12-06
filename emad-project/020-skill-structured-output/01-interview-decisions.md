# 020 skill-structured-output — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: skills that return data, not paragraphs, and pass it on.
2. Core problem: output is free Markdown; nothing can be validated, exported or chained.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Real data table, tabular numerals, one toolbar | — | CONFIRMED | §5 | — |
| D-02 | Definition UI | — | Column table first, JSON Schema as advanced view | Most authors aren't schema-literate | CONFIRMED | §5 | — |
| D-03 | Retry policy | — | 2 repairs then raw | Bounded cost, honest failure | CONFIRMED | §6 R3 | AC-03 |
| D-04 | Chaining match rule | — | Name-based subset | Simple and explainable; no fuzzy mapping | CONFIRMED | §6 R5 | AC-05 |
| D-05 | Google Sheets export | — | Out | Needs OAuth; revisit with MCP (022) | CONFIRMED | §2 | — |
