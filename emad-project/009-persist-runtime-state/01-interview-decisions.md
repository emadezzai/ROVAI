# 009 persist-runtime-state — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: when Chrome recycles the background worker, the chat keeps its context, the page is never left locked behind the agent overlay, and the UI never spins forever.
2. Core problem: `historyByTab` (`chat.ts:75`) and `state.ts` maps live only in memory; chat streams don't start keepalive.
3. Scope: Large (one folder) — history source, orphan cleanup, keepalive.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Source of truth for chat text | — | Existing IndexedDB conversations (`shared/storage/conversations.ts`); SW memory = cache keyed by `conversationId` (006) | No new store; survives browser restart too | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-02 | `clientHistory` payload rehydrate (`chat.ts:791-800`) | — | Removed once D-01 lands | One source, smaller messages | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-03 | Overlay records | — | Mirror `activeOverlays` to `chrome.storage.session`; on boot, stop overlays whose stream/task is gone | Prevents a page stuck behind the input barrier | CONFIRMED (assumption accepted) | §3 | AC-02 |
| D-04 | In-flight chat marker | — | `chrome.storage.session` `inflight:<convId>`; on boot emit `ERROR {code:'interrupted'}` per marker | UI leaves streaming state | CONFIRMED (assumption accepted) | §3 | AC-03 |
| D-05 | Keepalive during chat streams | — | Start on stream start, stop when count=0 (reuse `agent/keepalive.ts`) | Fewer recycles mid-answer | CONFIRMED (assumption accepted) | §5 | AC-04 |
| D-06 | Tool-call plumbing after rebuild | — | Rebuilt history is text-only (as today's client rehydrate) | Simpler; acceptable context loss | CONFIRMED (assumption accepted) | §5 | AC-01 |

## ADR-009-1 — IndexedDB is the conversation truth; SW memory is a cache
Consequence: SW reads IndexedDB on cache miss; UI keeps saving as today.
