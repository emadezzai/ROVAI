# 013 multi-provider-ai-sdk — Task Cards

Read first: design, `02-architecture.md`. Requires 010 DONE (`python3 tools/emad.py finish 010-unify-agent-loop` READY). Implementer model: **sonnet** (D-08). Commit after every card. `python3 tools/emad.py enter action 013-multi-provider-ai-sdk`.

- [ ] T-01 Catalog generator + coverage (foundation); depends on: —; references: D-01, D-03, AC-01.
  - Implementation: add deps (`ai`, all `@ai-sdk/*` model providers from design §1, browser-capable community packages); `ROVAI/scripts/gen-provider-catalog.mjs` (arch §1); `ROVAI/src/background/llm/providers/providers.allowlist.json` (community includes + Out list with reasons from design §2); output `catalog.generated.ts`; `factories.ts`.
  - Test: `python3 tools/test_map.py for ROVAI/src/background/llm/providers/catalog.generated.ts` → create `ROVAI/tests/unit/provider-catalog.test.ts` (coverage vs committed npm/docs snapshot; `--check` mode fails on drift).
  - Verify: V2 + `npm run build` succeeds with every `browserOk` provider bundled. Evidence: `python3 tools/evidence.py run --dir emad-project/013-multi-provider-ai-sdk/verification/01-ac01-coverage --name run -- "cd ROVAI && npx vitest run tests/unit/provider-catalog.test.ts && npm run build"`.
  - Recovery: a package fails in SW bundle → `browserOk:false` with reason, never a polyfill hack.

- [ ] T-02 Store, registry, slots; depends on: T-01; references: D-02, D-03, AC-02, AC-03, AC-08.
  - Implementation: `store.ts`, `registry.ts`, `slots.ts` (arch §2); schema in `ROVAI/src/shared/storage/schemas.ts`; secrets via existing `background/llm/api-key.ts` store (keyed by entry id).
  - Test: create `ROVAI/tests/unit/provider-registry.test.ts` (per-provider contract, mocked fetch host/header) and `ROVAI/tests/unit/provider-slots.test.ts`.
  - Verify: V4 (+ emad-interrogate on settings mapping).

- [ ] T-03 Adapter + `stream()` switch; depends on: T-02, 010 DONE; references: D-07, AC-04.
  - Implementation: `adapter.ts` (messages, tools, result mapping, thinking table, `complete()` helper); `ROVAI/src/shared/llm/stream.ts` uses `streamText`; mock path unchanged; `toGatewayError` reads `APICallError`.
  - Test: create `ROVAI/tests/unit/llm-adapter.test.ts` (round-trip properties); existing `stream`/agent/chat tests and `agent-loop-formal.test.ts` UNMODIFIED → green.
  - Verify: V4. Evidence: `verification/04-ac04-parity/run.log` (`cd ROVAI && npm run verify`).

- [ ] T-04 Remaining call sites + model names; depends on: T-03; references: AC-04.
  - Implementation: gateway (suggest→`fast`, translate→`chat`), followups (`fast`), autophagy, perplexify → `complete()`; `model-router.ts` → slots; remove MiniMax constants from `shared/llm/config.ts` except migration defaults; delete `shared/llm/client.ts`.
  - Test: update existing tests found by `tools/test_map.py for <files>`; grep test: no `new Anthropic(` and no `MiniMax-` literals outside `migrate.ts`/catalog.
  - Verify: V4.

- [ ] T-05 Image, TTS, STT through slots; depends on: T-03; references: D-03, AC-03.
  - Implementation: `background/tools/generate-image.ts` → `generateImage`; `shared/voice/tts.ts` → `generateSpeech`; `voice/stt-external.ts` → `transcribe`; tool offered only when slot resolves.
  - Test: update tests mapped by `tools/test_map.py`; add capability cases to `provider-slots.test.ts`.
  - Verify: V4. Evidence: `verification/03-ac03-capability/run.log`.

- [ ] T-06 Migration; depends on: T-02; references: D-06, AC-06.
  - Implementation: `migrate.ts` (arch §4), run at SW start before first LLM call.
  - Test: create `ROVAI/tests/unit/provider-migrate.test.ts` (idempotent, mapping, custom baseUrl).
  - Verify: V3 live: `evidence.py` storage snapshot before/after on seeded profile → `verification/06-ac06-migration/`.

- [ ] T-07 Providers UI + onboarding + header picker; depends on: T-02, T-04, T-05; references: D-02, D-03, AC-03, AC-05.
  - Implementation: `ROVAI/src/options/sections/Providers.tsx` (replaces `Model.tsx`, fields generated from catalog `settings`), onboarding `steps/ApiKey.tsx` → provider choice, `sidecar/components/Header.tsx` picker; all states from design §4.
  - Test: component tests per `tools/test_map.py`.
  - Verify: V3 live (`python3 tools/devloop.py start`; `evidence.py screenshot --cdp`): add second provider, switch Chat slot, page question + agent task → `verification/05-ac05-switch/`. Record bundle size delta in `03-execution-log.md`.

- [ ] T-08 Official OAuth logins; depends on: T-07 + owner provides OpenAI SIWC client registration; references: D-04, D-09, AC-07.
  - Scope: OpenAI SIWC first. Confirm from each provider's own docs whether OpenRouter (PKCE → user key) and Hugging Face (OAuth token for inference) are official third-party flows; add them only if yes. Nothing unofficial.
  - Implementation: `identity` permission; `chrome.identity.launchWebAuthFlow` OAuth (PKCE) per OpenAI SIWC docs; `auth:'oauth'` entries pass the token through the OpenAI provider's documented settings; refresh + sign-out.
  - Test: create `ROVAI/tests/unit/siwc-auth.test.ts` (token never leaves openai hosts, refresh, sign-out).
  - Verify: V3 live → `verification/07-ac07-siwc/`. Blocked (W-01) until registration exists.

- [ ] T-09 Quality gate & pre-push; depends on: T-01..T-07 (T-08 if unblocked); references: all ACs.
  - Implementation: update `.agents/skills/emad-verify-rovai/SKILL.md` (catalog `--check`, bundle size); AC-08 secrets scan; full emad-03-action chain; `python3 tools/emad.py finish 013-multi-provider-ai-sdk` READY; `04-owner-proof.md`. No push without "Okay, push".
