# 006 per-tab-abort — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: ask in two places at once; each answer finishes; stopping one never stops the other.
2. Core problem: one global `activeAbortController` (`chat.ts:70`) cancels every other stream; the sidecar accepts every stream event (`App.tsx:126` `isForThisTab = () => true`).
3. Scope: Small/Large boundary — one feature, touches SW + sidecar + NTP.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large (one folder) | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Two asks in parallel? | Both run together | Independent streams, independent cancel | Slightly higher token spend | CONFIRMED | §3 | AC-01, AC-02 |
| D-02 | Stream key: tab or conversation? | — | Key = `conversationId` | UI already binds a thread to the panel, not the tab (`App.tsx:104-108`); keying by tab mismatches | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-03 | New ask in same conversation | — | Aborts that conversation's previous stream only | Matches today's single-thread feel | CONFIRMED (assumption accepted) | §5 | AC-03 |
| D-04 | Max parallel streams | — | 3; 4th gets a visible "too many running" error | Cost ceiling | CONFIRMED (assumption accepted) | §5 | AC-04 |
| D-05 | Two streams want control of the same browser tab | — | Second gets tool error "tab busy (controlled by another chat)" | No double clicks on one page | CONFIRMED (assumption accepted) | §5 | AC-05 |
| D-06 | Cancel without id | — | Rejected `{ok:false}`; UI always sends id | No silent global stop | CONFIRMED (assumption accepted) | §5 | AC-02 |

## Glossary
- **Stream**: one USER_ASK turn, identified by `conversationId`.
- **Tab lease**: exclusive browser-control right a stream holds on a tab.

## ADR-006-1 — Streams keyed by conversation
Decision: `Map<conversationId, AbortController>` + `Map<tabId, conversationId>` lease. Consequence: events must carry `conversationId`; history map keys change too (shared with 009).
