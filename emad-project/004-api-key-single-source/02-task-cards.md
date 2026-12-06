# 004 api-key-single-source — Task Cards

Read first: `../000-venture-blueprint/05-architecture-spine.md`, `02-architecture.md`. Run `python3 tools/emad.py enter action 004-api-key-single-source`.

- [x] T-01 Fake LLM server + e2e storage helper (foundation); depends on: none; references: AD-06, AC-01.
  - Implementation: Node `http` server speaking Anthropic Messages SSE (`message_start`, `content_block_start`, `content_block_delta` text, `content_block_stop`, `message_delta`, `message_stop`) on `POST /v1/messages`; records last request headers/body; scripted replies queue (`enqueueText(text)`, `enqueueToolUse(name,input)`); `start()/stop()/lastRequest()`. Helper `setExtensionStorage(sw, area, obj)` and `dumpExtensionStorage(sw)` using `sw.evaluate`.
  - Location: new file — `ROVAI/tests/integration/fake-llm.ts`; reuse `startTestServer` style from `ROVAI/tests/integration/harness.ts`. Check how `@anthropic-ai/sdk` builds the URL from `baseURL` (`ROVAI/src/shared/llm/client.ts`) so path matches (`<baseUrl>/v1/messages`).
  - Verification seam: an SDK `stream()` call from `ROVAI/src/shared/llm/stream.ts` against the fake returns the scripted text.
  - Test: create `ROVAI/tests/unit/fake-llm.test.ts` — stream "hello" round-trip; expect text `hello`. `cd ROVAI && npx vitest run tests/unit/fake-llm.test.ts`.
  - Verify: V2 (infra).
  - Evidence: run.log via evidence.py into `verification/00-fake-llm/`.
  - Recovery: if SDK uses different path, mirror it; don't patch SDK.

- [x] T-02 `api-key.ts` + `config.ts` modules; depends on: none; references: D-01, D-03, D-07, AC-05.
  - Implementation: per `02-architecture.md` §4. In-memory cache + `chrome.storage.onChanged` invalidation. No `process.env` fallback.
  - Location: new files `ROVAI/src/background/llm/api-key.ts`, `ROVAI/src/background/llm/config.ts`; move `getLLMConfig` body from `ROVAI/src/shared/llm/storage.ts:17-80` (simplified).
  - Test: create `ROVAI/tests/unit/api-key.test.ts` (set/get/clear/status/invalid key/cache invalidation). Delete `ROVAI/tests/unit/key-manager.test.ts` with the module (T-05). Update `ROVAI/tests/unit/chat-tool-loop.test.ts` and `ROVAI/tests/unit/generate-image.test.ts` mocks from `shared/llm/storage` to `background/llm/config`.
  - Verify: V2.
  - Evidence: `verification/05-ac05-single-reader/run.log` (shared with T-05).

- [x] T-03 Migration v2 wired into SW boot; depends on: T-02; references: D-02, D-05, AC-02, AC-03.
  - Implementation: `migrateApiKeyV2()` per arch §5; call `runMigrations().then(migrateApiKeyV2)` at top of `ROVAI/src/background/sw.ts` (also on `onStartup`/`onInstalled` paths already present at `sw.ts:35-40`). Guard with `schemaVersion >= 2`.
  - Location: new `ROVAI/src/background/llm/migrate-key.ts`; edit `ROVAI/src/background/sw.ts`; `ROVAI/src/shared/storage/schemas.ts:56` drop `apiKey`.
  - Test (write FIRST, red): create `ROVAI/tests/unit/migrate-key.test.ts` — table: sync-plain, session-plain, session-cipher (encrypt with old seed in test), local-cipher, none; each run twice; expect local plaintext, sync/session cleared. Update `ROVAI/tests/unit/storage-schemas.test.ts` for removed field.
  - Verify: V4 (unit + interrogate probe: "what if both sync and session hold different keys?" → sync wins, documented).
  - Evidence: `verification/03-ac03-migration/run.log`; AC-02 e2e in T-06.

- [x] T-04 IPC handlers + UI rewiring; depends on: T-02; references: D-06, AC-04, AC-06.
  - Implementation: add `SETTINGS_API_KEY_SET/CLEAR/STATUS` to `MSG` + `MSG_CATEGORIES.settings` in `ROVAI/src/shared/ipc/types.ts`; zod-validate in `ROVAI/src/background/handlers/settings.ts`. Rewire `ROVAI/src/options/sections/Model.tsx:15-30` (status line, Save/Remove, 8 states), `ROVAI/src/onboarding/steps/ApiKey.tsx:2,18`, `ROVAI/src/sidecar/hooks/useSession.ts` (STATUS + onChanged).
  - Test: update `ROVAI/tests/unit/api-key-step.test.tsx` (sendMessage mocked, asserts SET payload); update `ROVAI/tests/unit/router.test.ts` (new types categorized); create `ROVAI/tests/unit/settings-api-key-handler.test.ts` (invalid key → `invalid-key`; STATUS never returns full key).
  - Verify: V3 via T-06.

- [x] T-05 Switch all callers, delete legacy; depends on: T-02, T-04; references: D-03, AC-05.
  - Implementation: replace imports of `getLLMConfig` from `shared/llm/storage` in `ROVAI/src/background/news-digest.ts:17`, `autophagy.ts:6`, `tools/generate-image.ts:3`, `handlers/inline.ts:7`, `handlers/voice.ts:8`, `handlers/chat.ts:6`, `tools/voice-browser-control.ts:5`. Replace `keyManager.getApiKey()` in `ROVAI/src/background/scheduled-tasks.ts:130`, `ROVAI/src/background/agent/resume.ts:39` with `getApiKey()`. Replace `settings.apiKey` read in `ROVAI/src/background/tools/perplexify-page.ts:151-155` with `getLLMConfig()`. Leave `ROVAI/src/sidecar/lib/*` for 005 (they still read `settings.apiKey` → will be `undefined`; 005 is next — OR do 005 immediately; do NOT ship 004 alone to users). Delete `ROVAI/src/background/key-manager.ts`, `ROVAI/src/options/options.ts`, key functions in `ROVAI/src/shared/llm/storage.ts`.
  - Test: create `ROVAI/tests/unit/api-key-single-reader.test.ts` — read all files under `src/`, assert `llm.apiKey`/`keyManager`/`settings.apiKey` appear only in `background/llm/*` (sidecar/lib allowed until 005 with a TODO-free explicit allowlist that 005 removes).
  - Verify: V2. `npm run typecheck && npm run lint && npm test`.

- [x] T-06 E2E proofs; depends on: T-01..T-05; references: AC-01, AC-02, AC-04, AC-06.
  - Implementation: create `ROVAI/tests/integration/api-key-store.test.ts` with 4 tests: restart persistence (same userDataDir relaunch), legacy sync migration (seed `chrome.storage.sync.set({settings:{...,apiKey:'sk-legacy-1234567890'}})`, reset `schemaVersion` to 1, `chrome.runtime.reload()` then wait new SW), masked status screenshot, remove flow. Use fake LLM (T-01) via `llm.baseUrl`.
  - Evidence commands (repo root):
    `python3 tools/evidence.py snapshot --dir emad-project/004-api-key-single-source/verification/02-ac02-sync-clean --label before -- "cd ROVAI && npx playwright test tests/integration/api-key-store.test.ts -g 'dump-storage'"` then after with `--expect changed`;
    `python3 tools/evidence.py run --dir emad-project/004-api-key-single-source/verification/01-ac01-restart -- "cd ROVAI && npm run build && npx playwright test tests/integration/api-key-store.test.ts --reporter=json > /tmp/pw.json; cp /tmp/pw.json ."` then `evidence.py attach` screenshots/report.
  - Also update `.agents/skills/emad-verify-rovai/SKILL.md` with a "Fake LLM" section (how to use T-01).
  - Verify: V3/V4.

- [x] T-07 Quality gate & pre-push; depends on: T-01..T-06; references: all ACs.
  - Implementation: run emad-03-action chain: emad-clean-code-guard, emad-ponytail, emad-test-guard, emad-verification (`python3 tools/evidence.py verify emad-project/004-api-key-single-source --fresh`), emad-live-testing, emad-interrogate (AC-02, AC-03), emad-code-review, emad-review, `python3 tools/security_gate.py`, `python3 tools/emad.py finish 004-api-key-single-source` → READY, write `04-owner-proof.md`.
  - Verify: all rows of `02-verification-plan.md`.
  - Recovery: fix cause, rerun, keep failed evidence. Never push; wait for "Okay, push".
