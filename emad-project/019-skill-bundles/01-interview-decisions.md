# 019 skill-bundles — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: give a skill real reference material (style guides, tables, templates) without bloating every prompt.
2. Core problem: a skill is one text field capped by practicality; no attachments, no progressive loading.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | File tree + code editor, mono sizes, single meter | — | CONFIRMED | §5 | — |
| D-02 | Executable scripts in skills | — | Not allowed | MV3 CSP forbids eval/remote code; security | CONFIRMED | §6 R1 | AC-03 |
| D-03 | Canonical format | — | SKILL.md with YAML frontmatter | Interoperable with Agent Skills ecosystem (021 import) | CONFIRMED | §6 R4 | AC-06 |
| D-04 | Limits | — | 20 files / 2 MB / 200 KB per read | Keeps IDB and context bounded | CONFIRMED | §6 R2 | AC-03 |
| D-05 | PDF support | — | Out; ask user to paste text | PDF parsing per read is heavy | CONFIRMED | §2 | — |
