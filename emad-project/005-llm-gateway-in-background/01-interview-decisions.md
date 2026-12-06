# 005 llm-gateway-in-background — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: suggestions, page translate, and key test keep working, but the key never leaves the background.
2. Core problem: UI pages build their own LLM clients with the raw key, violating Constitution Art. III.3.
3. Scope: Small. Move 4 call sites behind IPC.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Small, depends on 004 | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Where do UI LLM calls go? | — | New IPC request/response messages handled in background | Art. III.3; one place for errors/limits | CONFIRMED (assumption accepted) | §3 | AC-01, AC-02 |
| D-02 | Key "Test" button in Options | — | IPC `LLM_TEST_KEY` with candidate key; background calls API; returns ok/error only | Key typed by user still never stored by UI | CONFIRMED (assumption accepted) | §3 | AC-03 |
| D-03 | Enforce? | — | ESLint `no-restricted-imports`: `@anthropic-ai/sdk`, `shared/llm/client` banned outside `background/` | No new dependency | CONFIRMED (assumption accepted) | §5 | AC-04 |
| D-04 | Diagnostics HEAD ping | — | Move to background (`LLM_DIAGNOSTICS`) | Same host permission path | CONFIRMED (assumption accepted) | §3 | AC-03 |

## Glossary
- **LLM gateway**: `ROVAI/src/background/llm/` module set; the only code that builds a client.

## ADR-005-1 — Background is the only LLM caller
Decision: UI sends intent (suggest/translate/test), background owns key, client, retries, error mapping. Consequence: one extra IPC hop (~1–5 ms).
