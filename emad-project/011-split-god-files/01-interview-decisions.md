# 011 split-god-files — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal (developer-facing): each file does one job and fits in a reviewer's head.
2. Core problem: `chat.ts` (1257 lines, `handle` spans `:305-1257`) and `sidecar/App.tsx` (1236 lines, 16 hooks) mix many responsibilities.
3. Scope: Large. Pure move/extract refactor after 010; zero behavior change.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Order | — | After 010 (loop removal already shrinks chat.ts ~400 lines) | Avoid splitting code about to be deleted | CONFIRMED (assumption accepted) | §2 | — |
| D-02 | File size limit | — | ESLint `max-lines: ['error', {max: 500, skipBlankLines, skipComments}]` on `src/`, existing offenders listed in an override that shrinks over time | Ratchet, not big-bang | CONFIRMED (assumption accepted) | §5 | AC-03 |
| D-03 | chat.ts split | — | `handlers/chat/` folder: `index.ts` (dispatch ≤60 lines), `ask.ts`, `context.ts`, `transcripts.ts`, `followups.ts`, `history.ts` | One message group per file | CONFIRMED (assumption accepted) | §3 | AC-02 |
| D-04 | App.tsx split | — | Extract hooks: `useStreamEvents`, `useCourseBridge`, `useVideoStudy`, `useConversationSwitch`, `useOverlays` (palette/history/tasks toggles) | App = layout + composition | CONFIRMED (assumption accepted) | §3 | AC-02 |

## ADR-011-1 — Size ratchet
Decision: hard limit 500 lines for new/changed files; legacy offenders allowlisted and removed as they shrink.
