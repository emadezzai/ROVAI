# 004 api-key-single-source — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)
Date: 2026-11-24 · Source problem: architecture review item #4

## Goal (restated)
1. User goal: enter the MiniMax/Anthropic key once and have it work everywhere, after restarts.
2. Core problem: the key lives in 4 places, one of them syncs plaintext to the Google account, and the "encryption" uses a hard-coded seed.
3. Scope: single feature (Small). One store, one reader, one migration.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | Small | 1 folder | — | CONFIRMED | all | — |
| D-01 | Survive browser restart? | Yes, keep it | Key in `chrome.storage.local` | Same as most extensions; local disk is the trust boundary | CONFIRMED | §3,§5 | AC-01 |
| D-02 | Sync key across devices? | — | Never in `chrome.storage.sync` | Secrets must not ride Google sync; user re-enters per device | CONFIRMED (assumption accepted) | §5 | AC-02 |
| D-03 | Keep seed-based encryption? | — | Remove `KeyManager` crypto | Seed is in source → zero protection; honesty > theatre | CONFIRMED (assumption accepted) | §5 | AC-05 |
| D-04 | Multi-provider keys (`llm.apiKeys.*`)? | — | Drop | No caller uses `getAllApiKeys`; YAGNI | CONFIRMED (assumption accepted) | §3 | — |
| D-05 | Migrate existing users silently? | — | One-time migration on SW boot, schema v1→v2 | No re-entry needed | CONFIRMED (assumption accepted) | §5 | AC-03 |
| D-06 | Can UI read the key back? | — | UI writes via IPC, reads only `{configured, last4}` | Art. III.3: background owns LLM secrets | CONFIRMED (assumption accepted) | §4 | AC-04 |
| D-07 | `process.env` fallback in runtime? | — | Removed from extension runtime; tests inject key | Bundled `process` access is dead in MV3 | CONFIRMED (assumption accepted) | §5 | AC-05 |

## Glossary
- **API key store**: the single `chrome.storage.local` entry `llm.apiKey`.
- **Key reader**: `getApiKey()` in the background; the only code that returns the raw key.

## ADR-004-1 — One local plaintext key store
Context: 4 stores, fake crypto, sync leak. Decision: one `chrome.storage.local` key, read only in background. Consequence: honest threat model (device access = key access); UI shows masked status only.
