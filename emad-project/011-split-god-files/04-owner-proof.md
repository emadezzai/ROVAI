# 011 split-god-files — Owner Proof

Status: READY

## What Changed
- `ROVAI/src/background/handlers/chat.ts` (894 lines) was split into focused modules under `ROVAI/src/background/handlers/chat/` (`index.ts` dispatch ≤60 lines, `context.ts`, `transcripts.ts`, `followups.ts`, `session.ts`, `ask.ts`).
- `ROVAI/src/sidecar/App.tsx` (1343 lines) was slimmed below 500 lines by extracting `useStudyBridge.ts`, `useStreamEvents.ts`, and `useSend.ts`.
- Added an ESLint `max-lines: 500` ratchet on `ROVAI/src/**/*.{ts,tsx}` (with only the 7 pre-existing >500-line files allowlisted) so new god files fail lint automatically.

## Evidence
- Full CI & Unit Suite (`typecheck`, `lint`, `build`, `test:unit`): [run.log](verification/01-ac01-no-change/run.log)
- Structure Size Caps (`file-size.test.ts`): [run.log](verification/02-ac02-structure/run.log)
- ESLint `max-lines` Ratchet (`lint-boundaries.test.ts`): [run.log](verification/03-ac03-ratchet/run.log)
- E2E Sidecar Regression States (`sidecar-states.test.ts`): [run.log](verification/04-ac04-states/run.log), [state-empty.png](verification/04-ac04-states/state-empty.png), [state-answer.png](verification/04-ac04-states/state-answer.png), [state-history.png](verification/04-ac04-states/state-history.png)
