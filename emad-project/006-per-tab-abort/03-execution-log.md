# 006 per-tab-abort — Execution Log

## Completed Tasks
- **T-01 (`ROVAI/src/background/chat/streams.ts`, `ROVAI/tests/integration/fake-llm.ts`, `ROVAI/tests/unit/chat-streams.test.ts`):**
  - Implemented `MAX_STREAMS = 3`, `start(conversationId)`, `cancel(conversationId)`, `finish(conversationId, signal)`, `lease(tabId, conversationId)`, `release(conversationId)`, `owner(tabId)`, `count()`, and `_resetForTests()`.
  - Extended `fake-llm.ts` with `delayMs` streaming support and `abortedRequests()`.
  - Verified invariants I1–I5 with systematic interleaving sweep + broken-variant proof (`verification/05-ac05-lease/run.log` & `broken-variant.log`).
- **T-02 (`ROVAI/src/background/handlers/chat.ts`, `ROVAI/src/background/ports.ts`):**
  - Replaced global `activeAbortController` with per-`conversationId` stream registry (`streams.start` / `cancel` / `finish`) and per-tab lease (`streams.lease` / `release`).
  - Added `tab-busy` tool error when another conversation holds a lease on `toolTabId` and `too-many-streams` rejection when `MAX_STREAMS` is exceeded.
  - Replaced `broadcast('sidecar', ...)` in `USER_ASK` with `emitSidecar` tagging every stream event with `conversationId`.
  - Updated `ports.ts` `onConnect` overlay pause handling to per-tab state.
- **T-03 (`ROVAI/src/sidecar/App.tsx`, `ROVAI/src/sidecar/ipc.ts`, `ROVAI/src/ntp/App.tsx`, `ROVAI/src/ntp/ipc.ts`):**
  - Ensured `conversationId` is initialized before `USER_ASK` and included in both `USER_ASK` and `USER_CANCEL` payloads.
  - Replaced `isForThisTab` in `sidecar/App.tsx` with `isForThisConversation` filtering strictly by `conversationId`; updated `ntp/App.tsx` `connectNtpStream` listener similarly.
  - Added `[data-testid="stream-cap-error"]` alert banner in `sidecar/App.tsx` when `too-many-streams` is returned.
- **T-04 (`ROVAI/tests/unit/chat-tool-loop.test.ts`, `ROVAI/tests/unit/sidecar-stream-filter.test.tsx`, `ROVAI/tests/integration/concurrent-streams.test.ts`):**
  - Added `USER_CANCEL` + `conversationId` broadcast assertions to `chat-tool-loop.test.ts`.
  - Created `sidecar-stream-filter.test.tsx` verifying foreign `conversationId` events are dropped.
  - Created Playwright E2E `concurrent-streams.test.ts` verifying AC-01, AC-02, AC-04, and AC-06 against the built extension + `fake-llm`.
