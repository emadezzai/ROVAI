# 013 multi-provider-ai-sdk — Execution Log

## Completed Tasks
- **T-01 catalog:** `ROVAI/scripts/gen-provider-catalog.mjs` generates `src/shared/providers/catalog.generated.ts` (55 providers: 42 first-party `@ai-sdk/*`, `openai-compatible` and 12 community providers) and `src/background/llm/providers/factories.generated.ts`. Capabilities come from constructing a model of each kind on the real provider; settings and model ids come from the package typings. 17 excluded packages carry written reasons in `providers.allowlist.json`. `google-vertex` uses its `/edge` entry (the default entry pulls Node-only `google-auth-library` and breaks the MV3 build).
- **T-02 store/registry/slots:** `providers/{store,registry,slots}.ts`; entries and slots in `providers.v1`, secrets in `providers.v1.secrets`, UI sees only configured + last four.
- **T-03 adapter + stream:** `shared/llm/adapter.ts` (Anthropic-shaped history ⇄ ModelMessage, tool pairing repair), `shared/llm/stream.ts` on `streamText`, `shared/llm/model-resolver.ts` seam registered by the service worker.
- **T-04 call sites:** gateway, followups, autophagy, perplexify, news digest, inline, voice, scheduled tasks, resume, agent handlers all run on slots (`complete()` / `stream({slot})`). Anthropic client and MiniMax-only test/diagnostic IPC deleted. Routing "Auto" now picks the Fast or Chat slot.
- **T-05 media:** image (`generateImage`), speech (`generateSpeech`, MiniMax T2A wrapped as a speech model because `@ai-sdk/minimax` ships none), transcription helper (`transcribe`; the live mic still uses Web Speech). `generate_image` is hidden from the model when no image provider exists.
- **T-06 migration:** `providers/migrate.ts`, boot order migrations → resume, plus `onLegacyKeyWritten` for keys written after boot.
- **T-07 UI:** Settings → Model & AI (providers list, key + auto-picked model, advanced settings folded, other slots folded), onboarding provider step, diagnostics on providers, models fetched with the key (`providers/model-list.ts`).
- **T-08 sign-in:** OpenRouter official PKCE sign-in (`providers/oauth.ts`, `identity` permission). OpenAI Sign in with ChatGPT and Hugging Face need an owner-registered client id: follow-up (D-10).
- **T-09:** adversarial reviews (secrets; adapter/migration/cancel), fixes, evidence re-run, owner proof.

## Measurements
- Service-worker bundle: 652 kB before → 4.11 MB now (+3.46 MB, target was +3 MB). `@neon/ai-sdk-provider` and `@aihubmix/ai-sdk-provider` are ~22% of the source; owner decision pending.
- Production source maps are now emitted only in development mode (they were 30 MB with all providers); `dist/` is 10 MB.

## Deviations from the plan
- Thinking uses the AI SDK's provider-independent `reasoning` option instead of a per-provider table (R8 simplified); MiniMax M2.x still skips it.
- AC-07 narrowed from "Sign in with ChatGPT" to "official sign-in" (OpenRouter), see decision D-10.
- Chat cancel frees its concurrency slot immediately (needed because the AI SDK winds a cancelled stream down more slowly); a signal guard stops the old turn releasing a newer one.
- Old single-key UI, `SETTINGS_API_KEY_SET/CLEAR`, `LLM_TEST_KEY`, `LLM_DIAGNOSTICS` were removed; their e2e tests were rewritten against the Providers screen.

## Known gaps
- No real-key run for providers other than OpenRouter (all others were exercised with local fake servers and mocked fetch).
- Image generation was not run against a real paid model; selection of the image model was.
