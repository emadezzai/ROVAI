# 009 persist-runtime-state — Task Cards

Read first: spine, `02-architecture.md`. Requires 006 merged. `python3 tools/emad.py enter action 009-persist-runtime-state`.

- [ ] T-01 SW-kill e2e harness (foundation); depends on: 006; references: AC-01..AC-03.
  - Implementation: helper `killServiceWorker(context)` + `waitForNewServiceWorker(context)` in `ROVAI/tests/integration/harness.ts` (CDP `ServiceWorker.stopAllWorkers`; fallback: navigate a page to `chrome://serviceworker-internals` and click Stop). Prove it with a tiny test that module state resets (e.g., `self.__probe` set via `sw.evaluate`, gone after kill).
  - Test: create `ROVAI/tests/integration/sw-lifecycle.test.ts` (probe case).
  - Verify: V2 infra. Evidence: `verification/00-harness/run.log`.

- [ ] T-02 History from IndexedDB; depends on: T-01; references: D-01, D-02, D-06, AC-01.
  - Implementation: new `ROVAI/src/background/chat/history.ts`; replace `historyByTab`/`tabHistory`/`forgetTabConversation` in `ROVAI/src/background/handlers/chat.ts:75-90` (callers of `forgetTabConversation` updated to `forget(convId)` or removed if tab-scoped); delete client rehydrate block `chat.ts:~791-820`; remove `history` from sidecar `askMsg` (`ROVAI/src/sidecar/App.tsx:~606-629`) and NTP `askAssistant` (`ROVAI/src/ntp/ipc.ts:106-120`).
  - Test: create `ROVAI/tests/unit/chat-history.test.ts` (fake-indexeddb: miss→rebuild, filters hidden/ephemeral, slice 40, dedupe question, isolated→[]); update `ROVAI/tests/unit/chat-tool-loop.test.ts`. E2E AC-01 in `ROVAI/tests/integration/sw-lifecycle.test.ts`.
  - Verify: V3. Evidence: `verification/01-ac01-context/`.

- [ ] T-03 Overlay persistence + boot recovery; depends on: T-01; references: D-03, AC-02.
  - Implementation: `ROVAI/src/background/handlers/overlay.ts:21` (`startOverlay`) write `overlay:<tabId>` with owner; `:93` (`stopOverlay`) remove it. New `ROVAI/src/background/recovery.ts`; in `ROVAI/src/background/sw.ts:34` chain `resumeInterruptedTasks().then(recoverRuntime)`.
  - Test: create `ROVAI/tests/unit/recovery.test.ts` (orphan removed, owned kept); e2e AC-02.
  - Verify: V4. Evidence: `verification/02-ac02-no-stuck/` incl. `evidence.py snapshot` of `storage.session` before/after.

- [ ] T-04 Inflight markers + keepalive ref-count + UI interrupted state; depends on: T-02; references: D-04, D-05, AC-03, AC-04, AC-05.
  - Implementation: `ROVAI/src/background/agent/keepalive.ts` ref-count API; chat USER_ASK acquire/release + `inflight:` marker; `CHAT_INFLIGHT_STATUS` message (AD-02); sidecar/NTP render interrupted + Retry (`ROVAI/src/sidecar/hooks/useStreaming.ts` ERROR case, NTP equivalent).
  - Test: create `ROVAI/tests/unit/keepalive.test.ts`; update `ROVAI/tests/unit/state.test.ts`; e2e AC-03; hygiene assertion AC-05.
  - Verify: V3/V2. Evidence: `verification/03-ac03-interrupted/`, `04-ac04-keepalive/`, `05-ac05-hygiene/`.

- [ ] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full emad-03-action chain incl. emad-interrogate on AC-02; add "kill SW" recipe to `.agents/skills/emad-verify-rovai/SKILL.md`; `tools/emad.py finish 009-persist-runtime-state` READY; `04-owner-proof.md`. No push without "Okay, push".
