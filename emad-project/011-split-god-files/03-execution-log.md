# 011 split-god-files — Execution Log

## Completed Tasks
- **T-01 (`ROVAI/tests/integration/sidecar-states.test.ts`):**
  - Created E2E regression test capturing `state-empty.png`, `state-answer.png`, and `state-history.png` before and after the split.
- **T-02 (`ROVAI/src/background/handlers/chat/`):**
  - Split `handlers/chat.ts` (894 lines) into `index.ts` (dispatch ≤60 lines), `context.ts`, `transcripts.ts`, `followups.ts`, `session.ts`, and `ask.ts`, and removed `handlers/chat.ts`.
- **T-03 (`ROVAI/src/sidecar/App.tsx`, `ROVAI/src/sidecar/hooks/{useStudyBridge,useStreamEvents,useSend}.ts`):**
  - Extracted study/course/video bridge, port/runtime stream event listener, and message send/cancel/prompt handlers out of `App.tsx` (reducing `App.tsx` from 1343 lines to ≤500 lines).
- **T-04 (`ROVAI/.eslintrc.cjs`, `ROVAI/tests/unit/file-size.test.ts`, `ROVAI/tests/unit/lint-boundaries.test.ts`):**
  - Added ESLint `max-lines` rule (`max: 500`, skipping blank lines and comments) on `src/**/*.{ts,tsx}` with explicit allowlist override for the 7 pre-existing >500-line files.
  - Added `file-size.test.ts` (AC-02) and extended `lint-boundaries.test.ts` with 600-line bloat rejection (AC-03).
