# 006 per-tab-abort — Task Cards

Read first: spine (AD-05), `02-architecture.md`. Independent of 004 except fake LLM (004 T-01). `python3 tools/emad.py enter action 006-per-tab-abort`.

- [ ] T-01 `streams.ts` registry + formal test (foundation); depends on: 004 T-01; references: D-01, D-03, D-04, D-05, AC-02, AC-04, AC-05.
  - Implementation: new `ROVAI/src/background/chat/streams.ts` per arch §4. Extend `ROVAI/tests/integration/fake-llm.ts` with `delayMs` and `abortedRequests()`.
  - Test (first): create `ROVAI/tests/unit/chat-streams.test.ts` — unit cases + exhaustive interleaving (I1–I5) + broken variant flag (e.g., `finish` ignoring signal via test-only injected impl) proven caught.
  - Verify: V5 (AC-05), V4 unit part of AC-02. Evidence: `verification/05-ac05-lease/run.log`, `broken-variant.log`.

- [ ] T-02 SW wiring; depends on: T-01; references: D-01, D-03, D-06, AC-02, AC-03.
  - Implementation: `ROVAI/src/background/handlers/chat.ts`: delete `activeAbortController` (`:70,:401-407,:593-598,:1236-1238`); USER_ASK reads required `conversationId` (zod in handler), calls `streams.start`; USER_CANCEL → `streams.cancel(conversationId)`; `finally` uses `streams.release` for overlay/debugger cleanup (`:1239-1250`); every `broadcast('sidecar', …)` adds `conversationId` (14 sites). Overlay mount sites (~`:995`, `:1010-1020`) call `streams.lease` and return a `tab-busy` tool error to the model on false. `ROVAI/src/background/ports.ts:42-52` pause only the sender tab's overlay. Add `too-many-streams`/`tab-busy` codes per spine.
  - Test: update `ROVAI/tests/unit/chat-tool-loop.test.ts` (payload now needs conversationId; add case: broadcasts carry conversationId — spy `broadcast`); create assertion that USER_CANCEL without id → invalid-payload.
  - Verify: V4.

- [ ] T-03 Sidecar + NTP wiring; depends on: T-02; references: D-02, D-06, AC-01, AC-03.
  - Implementation: `ROVAI/src/sidecar/App.tsx` — ensure conversationId exists before send (`:485-640`), include in `askMsg` (`:618-630`), replace `isForThisTab` (`:126`) with conversation filter (used at `:1028`, port handler `:129+`), cancel payloads (`:718-719`, `:1042`), `ROVAI/src/sidecar/ipc.ts:46-51`. NTP: `ROVAI/src/ntp/ipc.ts:106-120` add `conversationId` param; `ROVAI/src/ntp/App.tsx:88-93` pass it; filter events.
  - Test: update `ROVAI/tests/llm/sidecar-ui.test.tsx` or create `ROVAI/tests/unit/sidecar-stream-filter.test.tsx` (event with other conv id ignored). E2E: create `ROVAI/tests/integration/concurrent-streams.test.ts` (AC-01..AC-04, AC-06) using fake LLM.
  - Verify: V3/V4. Evidence: folders 01–04, 06.

- [ ] T-04 Cap + tab-busy UI copy; depends on: T-03; references: D-04, D-05, AC-04, AC-05.
  - Implementation: render `too-many-streams` and `tab-busy` messages in existing error block (`data-testid="stream-cap-error"`); Esc stops own stream (check existing key handler in `ROVAI/src/sidecar/components/MessageInput.tsx`).
  - Test: e2e screenshot of cap message.
  - Verify: V3.

- [ ] T-05 Quality gate & pre-push; depends on: T-01..T-04; references: all ACs.
  - Implementation: full emad-03-action chain incl. emad-interrogate (AC-01/02/06) and emad-formal-verification evidence (AC-05); `tools/emad.py finish 006-per-tab-abort` READY; `04-owner-proof.md` with side-by-side screenshot. No push without "Okay, push".
