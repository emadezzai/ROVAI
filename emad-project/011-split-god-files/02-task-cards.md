# 011 split-god-files — Task Cards

Read first: spine, `02-architecture.md`. Requires 010 merged. Every card = move-only commit. `python3 tools/emad.py enter action 011-split-god-files`.

- [ ] T-01 Baseline evidence (foundation); depends on: 010; references: AC-01, AC-04.
  - Implementation: record baseline `npm test` + Playwright pass list and the 6 sidecar state screenshots BEFORE any move. Create `ROVAI/tests/integration/sidecar-states.test.ts` (fake LLM drives streaming/tool/error states; course state via fixture message) if no existing test captures them.
  - Evidence: `python3 tools/evidence.py run --dir emad-project/011-split-god-files/verification/01-ac01-no-change --name before -- "cd ROVAI && npm test && npm run build && npx playwright test --reporter=list"`; screenshots via `evidence.py attach` into `verification/04-ac04-states/`.
  - Verify: V3 baseline.

- [ ] T-02 Split `handlers/chat.ts` → `handlers/chat/`; depends on: T-01; references: D-03, AC-01, AC-02.
  - Location: `git mv ROVAI/src/background/handlers/chat.ts ROVAI/src/background/handlers/chat/ask.ts` then extract per arch §1; update `ROVAI/src/background/ipc-router.ts:20` import; update mocks in `ROVAI/tests/unit/chat-tool-loop.test.ts`, `chat-characterization.test.ts`, `chat-history.test.ts` to new paths.
  - Test: full unit suite green.
  - Verify: V3 (via T-05).

- [ ] T-03 Split `sidecar/App.tsx` into hooks; depends on: T-01; references: D-04, AC-01, AC-02, AC-04.
  - Location: `ROVAI/src/sidecar/App.tsx` → new `ROVAI/src/sidecar/hooks/{useStreamEvents,useCourseBridge,useVideoStudyBridge,useConversationSwitch,usePanels,useSend}.ts`. Keep refs (`handleSendRef`, `conversationIdRef`, …) semantics identical; watch `useCallback` deps (react-hooks lint if present).
  - Test: `npx vitest run tests/llm/sidecar-ui.test.tsx tests/unit/course-study.test.tsx` + T-05 e2e.
  - Verify: V3.

- [ ] T-04 `max-lines` ratchet; depends on: T-02, T-03; references: D-02, AC-03.
  - Location: `ROVAI/.eslintrc.cjs` rule + offender override list (measured with `wc -l`).
  - Test: extend `ROVAI/tests/unit/lint-boundaries.test.ts` (600-line file → error); create `ROVAI/tests/unit/file-size.test.ts` for AC-02.
  - Verify: V2/V1. Evidence: `verification/02-ac02-structure/`, `verification/03-ac03-ratchet/`.

- [ ] T-05 After-evidence + quality gate; depends on: T-02..T-04; references: all ACs.
  - Implementation: rerun T-01 commands (no `--name before`), compare pass sets and screenshots; full emad-03-action chain; `tools/emad.py finish 011-split-god-files` READY; `04-owner-proof.md`. No push without "Okay, push".
