# 011 split-god-files — feature design

- Feature ID: 011 · Phase 2 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 010 · UI impact: YES (no visual change; sidecar regression screenshots)
- Reverse required: NO

## 1. Current Baseline (verified)
- `ROVAI/src/background/handlers/chat.ts`: 1257 lines; `handle()` `:305-1257` with branches PING `:309`, OPEN_SIDECAR `:318`, COURSE_TRANSCRIPT_REQ `:332`, STUDY_VIDEO `:364`, VIDEO_TRANSCRIPT_REQ `:378`, USER_CANCEL `:401`, NTP_QUERY `:410`, SEED_HISTORY `:478`, SUGGEST_FOLLOWUPS `:500`, USER_ASK `:558-1253`.
- `ROVAI/src/sidecar/App.tsx`: 1236 lines; port/runtime listeners `:129-230,~:1000-1035`, course study `:665-745`, video study `:745-790`, send `:485-665`, panels `:370-440`.
- Other large files to watch (not in scope): `content/transcript.ts` 775, `content/linkedin-study.ts` 706, `sidecar/components/MessageInput.tsx` 673, `shared/llm/tools.ts` 644.
- Preserve: all behavior, message names. Risk: React hook dependency changes causing re-render loops.

## 2. Scope
In: split chat.ts and App.tsx per D-03/D-04, `max-lines` ratchet.
Out: other large files (allowlisted), renames of public message types.

## 3. Target shape
```mermaid
flowchart TB
  subgraph handlers/chat/
    I[index.ts dispatch] --> A[ask.ts USER_ASK]
    I --> T[transcripts.ts course+video]
    I --> F[followups.ts]
    I --> H[history.ts SEED_HISTORY, NEW_CHAT]
    A --> C[context.ts page text/media/skills]
  end
  subgraph sidecar/
    APP[App.tsx layout] --> S1[useStreamEvents]
    APP --> S2[useCourseBridge]
    APP --> S3[useVideoStudy]
    APP --> S4[useConversationSwitch]
    APP --> S5[useOverlays]
  end
```

## 4. UI states
No change. Regression screenshots: empty, streaming, tool step, course study, history drawer, error.

## 5. Rules
- R1: Moves only — no logic edits in the same commit (reviewable diffs).
- R2: `index.ts` dispatch ≤60 lines; each new file ≤500 lines (D-02).
- R3: New hooks have no hidden module state; all state via props/context.

## 6. Acceptance Criteria
AC-01: No behavior change — Given the full Vitest + Playwright suites, When run before and after, Then identical pass set. [R2 · V3]
AC-02: Structure — Given the repo, When measured, Then `handlers/chat/*` and `sidecar/App.tsx` are each ≤500 lines and `handle` dispatch ≤60 lines. [R0 · V1]
AC-03: Ratchet — Given a new 600-line file in `src/`, When lint runs, Then it fails `max-lines`. [R1 · V2]
AC-04: Sidecar renders all states — Given dev build, When the 6 regression states are opened, Then screenshots match pre-refactor layout. [R2 · V3]

## 7. Non-functional
- Bundle size change ≤1%. No new dependencies.

## 8. Owner Summary
The two biggest files get cut into small, named pieces so the next fix is faster and safer. Nothing changes on screen. Proof: all tests pass before and after + screenshots of the main chat states.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-03, D-04 | §3 | AC-01 | R2 | V3 |
| D-02, D-03 | §5 R2 | AC-02 | R0 | V1 |
| D-02 | §5 | AC-03 | R1 | V2 |
| D-04 | §4 | AC-04 | R2 | V3 |
