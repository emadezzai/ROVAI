# 008 layer-boundaries — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal (developer-facing): each part of the extension depends only on `shared/`, so a change in background code can't break or bloat UI pages.
2. Core problem: `shared` imports from `background` and `content`; onboarding UI imports background modules.
3. Scope: Small. Fix 5 imports + one lint rule that stops regressions.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Small | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | Layer rule (rev. 2026-11-24 planning) | — | 4 runtime contexts: shared (imports none), background, page (`content`,`inline`), UI (`sidecar`,`ntp`,`options`,`onboarding`,`overlay`,`pdf`,`voice`,`export`); cross-context only via `shared` types or IPC; intra-context imports allowed | Per-folder rule would force ~12 pointless moves of UI-to-UI reuse | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-02 | Enforcement tool | — | ESLint `no-restricted-imports` via `overrides` in `ROVAI/.eslintrc.cjs` | No new dependency (ponytail) | CONFIRMED (assumption accepted) | §5 | AC-01 |
| D-03 | Onboarding state module | — | Move `background/onboarding/state.ts` → `shared/onboarding/state.ts` | It is pure `chrome.storage.local`; no IPC needed | CONFIRMED (assumption accepted) | §3 | AC-03 |
| D-04 | Transcript types | — | Move `ChapterMarker`, `TranscriptSegment` → `shared/types/transcript.ts` | Types belong to the contract layer | CONFIRMED (assumption accepted) | §3 | AC-02 |
| D-06 | background importing UI libs (`voice/tts`, `voice/ipc`, `pdf/extract`) | — | Move to `shared/voice/`, `shared/pdf/` | Pure libs belong to shared | CONFIRMED (planning amendment, owner to review) | §1 | AC-02 |
| D-05 | Rule severity | — | `error` (not warn) | Warnings already ignored (247 ceiling) | CONFIRMED (assumption accepted) | §5 | AC-01 |

## ADR-008-1 — Lint-enforced layers
Decision: encode D-01 as lint overrides. Consequence: a cross-layer need must go through `shared` types or IPC.
