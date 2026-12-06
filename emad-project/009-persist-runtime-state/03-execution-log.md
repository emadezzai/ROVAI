# 009 persist-runtime-state — Execution Log

## Completed Tasks
- **T-01 (`ROVAI/tests/integration/harness.ts`, `ROVAI/tests/integration/sw-lifecycle.test.ts`):**
  - Added `killServiceWorker(context)` (CDP `ServiceWorker.stopAllWorkers`) and `waitForNewServiceWorker(context)` helpers.
  - Verified module state reset (`self.__probe`) across SW termination.
- **T-02 (`ROVAI/src/background/chat/history.ts`, `ROVAI/src/background/handlers/chat.ts`, `ROVAI/src/sidecar/App.tsx`, `ROVAI/src/ntp/ipc.ts`, `ROVAI/src/ntp/App.tsx`):**
  - Implemented `chat/history.ts` (`get`, `append`, `forget`) rebuilding last 40 non-hidden, non-ephemeral user/assistant turns from IndexedDB on SW cache miss and deduping trailing user question.
  - Replaced `historyByTab`/`tabHistory` in `handlers/chat.ts`, deleted `clientHistory` rehydration, and removed `history` from `sidecar` and `ntp` `USER_ASK` payloads.
- **T-03 (`ROVAI/src/background/recovery.ts`, `ROVAI/src/background/handlers/overlay.ts`, `ROVAI/src/background/sw.ts`):**
  - Persisted `overlay:<tabId>` with `{ owner, createdAt }` in `storage.session` on `startOverlay` and cleared on `stopOverlay`.
  - Implemented `recoverRuntime()` chained after `resumeInterruptedTasks()` in `sw.ts` to stop and clear orphan overlays.
- **T-04 (`ROVAI/src/background/agent/keepalive.ts`, `ROVAI/src/background/state.ts`, `ROVAI/src/shared/ipc/types.ts`, `ROVAI/src/sidecar/App.tsx`):**
  - Added ref-counted `acquire(key)` / `release(key)` keepalive API used by both `state.ts` (`agent:<taskId>`) and `handlers/chat.ts` (`chat:<convId>`).
  - Added `inflight:<convId>` markers, `CHAT_INFLIGHT_STATUS` IPC, `ERROR{code:'interrupted'}` broadcast on boot recovery, and sidecar `[data-testid="stream-interrupted"]` + `[data-testid="stream-retry"]` UI.
