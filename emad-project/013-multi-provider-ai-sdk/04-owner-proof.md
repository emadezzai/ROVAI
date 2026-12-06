# 013-multi-provider-ai-sdk — Proof for the owner

Status: READY

## What you asked for

Make ROVAI work with any AI provider the Vercel AI SDK supports, using your own API keys, instead of only MiniMax. Image and voice models are picked automatically from providers that can do them, and you shouldn't have to type model names.

## What changed

- Settings → Model & AI now has a **Providers** list. You add a provider, paste a key, and the app fetches that provider's models and picks a good chat model for you (plus a fast one, and an image model when the provider has one).
- 55 providers are available (OpenAI, Claude, Gemini, DeepSeek, Groq, Mistral, xAI, OpenRouter, Ollama, Alibaba Qwen, ElevenLabs and many more). Optional provider settings are hidden under "Advanced".
- Other tasks (agent, quick helpers, images, voice) use the same provider by default; you can change them in one folded section.
- "Sign in with OpenRouter" works with OpenRouter's official sign-in.
- Your existing MiniMax setup moves over by itself; nothing to redo.
- The old "MiniMax API key" box is gone, replaced by the provider list. The first-run screen now asks to connect a provider.

## See it yourself

![screen](./verification/03-ac03-capability/screenshot.png)
![screen](./verification/05-ac05-switch/settings-chat-slot-provider-B.png)
![screen](./verification/05-ac05-switch/before-switch-provider-A.png)
![screen](./verification/05-ac05-switch/after-switch-provider-B.png)
![screen](./verification/06-ac06-migration/screenshot.png)

## The proof

### Records before and after

No database record was expected to change.

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `/usr/local/opt/python@3.15/bin/python3.15 /Users/emadezz/Documents/comet-app/tools/securit` | ✅ passed (exit 0) | verification/00-security/security.log |
| `echo 'red proof: snapshot with unknown provider brand-new-provider fails the coverage test` | ✅ passed (exit 0) | verification/01-ac01-coverage/red.log |
| `cd ROVAI && npx vitest run tests/unit/provider-catalog.test.ts` | ✅ passed (exit 0) | verification/01-ac01-coverage/run.log |
| `cd ROVAI && sed -i.bak 's/"zai"$/"zai", "brand-new-provider"/' tests/fixtures/ai-sdk-npm-s` | ✅ passed (exit 0) | verification/01-ac01-coverage/red.log |
| `cd ROVAI && npx vitest run tests/unit/provider-catalog.test.ts && node scripts/gen-provide` | ✅ passed (exit 0) | verification/01-ac01-coverage/run.log |
| `cd ROVAI && sed -i.bak 's/"zai"$/"zai", "brand-new-provider"/' tests/fixtures/ai-sdk-npm-s` | ✅ passed (exit 0) | verification/01-ac01-coverage/red.log |
| `cd ROVAI && npx vitest run tests/unit/provider-catalog.test.ts && node scripts/gen-provide` | ✅ passed (exit 0) | verification/01-ac01-coverage/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-registry.test.ts tests/unit/provider-slots.` | ✅ passed (exit 0) | verification/02-ac02-fidelity/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-registry.test.ts tests/unit/provider-slots.` | ✅ passed (exit 0) | verification/02-ac02-fidelity/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-registry.test.ts tests/unit/provider-slots.` | ✅ passed (exit 0) | verification/02-ac02-fidelity/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-slots.test.ts tests/unit/provider-media.tes` | ✅ passed (exit 0) | verification/03-ac03-capability/run.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/03-ac03-` | ✅ passed (exit 0) | verification/03-ac03-capability/live.log |
| `cd ROVAI && npx vitest run tests/unit/provider-slots.test.ts tests/unit/provider-media.tes` | ✅ passed (exit 0) | verification/03-ac03-capability/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-slots.test.ts tests/unit/provider-media.tes` | ✅ passed (exit 0) | verification/03-ac03-capability/run.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/03-ac03-` | ✅ passed (exit 0) | verification/03-ac03-capability/live.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/03-ac03-` | ✅ passed (exit 0) | verification/03-ac03-capability/live.log |
| `cd ROVAI && npx vitest run tests/unit/llm-adapter.test.ts tests/unit/llm-retry.test.ts tes` | ✅ passed (exit 0) | verification/04-ac04-parity/run.log |
| `cd ROVAI && npx vitest run tests/unit/llm-adapter.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/04-ac04-parity/broken-variant.log |
| `cd ROVAI && npm run typecheck && npm run lint && npx vitest run` | ❌ failed (exit 1) | verification/04-ac04-parity/run.log |
| `cd ROVAI && npx vitest run tests/unit/llm-adapter.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/04-ac04-parity/broken-variant.log |
| `cd ROVAI && npm run typecheck && npm run lint && npx vitest run` | ❌ failed (exit 1) | verification/04-ac04-parity/run.log |
| `cd ROVAI && npx vitest run tests/unit/llm-adapter.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/04-ac04-parity/broken-variant.log |
| `cd ROVAI && npm run typecheck && npm run lint && npx vitest run` | ✅ passed (exit 0) | verification/04-ac04-parity/run.log |
| `cd ROVAI && npm run typecheck && npm run lint && npx vitest run` | ✅ passed (exit 0) | verification/04-ac04-parity/run.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/05-ac05-` | ✅ passed (exit 0) | verification/05-ac05-switch/run.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/05-ac05-` | ❌ failed (exit 1) | verification/05-ac05-switch/run.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/05-ac05-` | ✅ passed (exit 0) | verification/05-ac05-switch/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts` | ✅ passed (exit 0) | verification/06-ac06-migration/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/06-ac06-migration/broken-variant.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/06-ac06-` | ✅ passed (exit 0) | verification/06-ac06-migration/live.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts` | ✅ passed (exit 0) | verification/06-ac06-migration/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/06-ac06-migration/broken-variant.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts` | ✅ passed (exit 0) | verification/06-ac06-migration/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-migrate.test.ts -t 'broken variant'` | ✅ passed (exit 0) | verification/06-ac06-migration/broken-variant.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/06-ac06-` | ✅ passed (exit 0) | verification/06-ac06-migration/live.log |
| `cd ROVAI && SCREENSHOT_DIR=../emad-project/013-multi-provider-ai-sdk/verification/06-ac06-` | ✅ passed (exit 0) | verification/06-ac06-migration/live.log |
| `cd ROVAI && npx vitest run tests/unit/provider-oauth.test.ts` | ✅ passed (exit 0) | verification/07-ac07-oauth/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-oauth.test.ts` | ✅ passed (exit 0) | verification/07-ac07-oauth/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-slots.test.ts tests/unit/provider-registry.` | ✅ passed (exit 0) | verification/08-ac08-secrets/run.log |
| `cd ROVAI && npx vitest run tests/unit/provider-slots.test.ts tests/unit/provider-registry.` | ✅ passed (exit 0) | verification/08-ac08-secrets/run.log |

## How to check it yourself

1. Open the extension's Settings → **Model & AI** and press **Add provider**.
2. Pick a provider, paste your key, and wait a second: the chat model fills in by itself. Press **Add provider**.
3. Press **Test** next to it: it should say "Connection works".
4. Open the side panel and ask a question: the answer comes from that provider.
5. To switch providers, add a second one and change the **Chat** row; the next question goes to the new provider.

## Security

Security gate passed (gitleaks found no leaks; semgrep and osv-scanner are not installed, so they did not run). An independent review found that a saved key could be sent to a changed address; that is fixed and tested: changing a provider's address now removes its saved key, and only a provider's own secret fields are accepted.

## Not verified / risks

- Only OpenRouter was tested with a real key. Every other provider was tested with local fake servers, so a real-key problem with one specific provider is still possible.
- "Sign in with ChatGPT" (Codex/ChatGPT Plus) and Hugging Face sign-in are **not** included: they need you to register the app with them first. Claude Pro/Max login is not possible (Anthropic forbids it). CLI tools (Claude Code, Codex CLI, Gemini CLI) are not supported by design.
- Live microphone input still uses the browser's built-in speech recognition; a provider "transcription" slot exists but nothing uses it yet.
- The extension's background script grew from 0.65 MB to 4.1 MB (+3.5 MB, above the +3 MB goal). Dropping two community gateway providers (Neon, AIHubMix) would bring it under; your call.
- Image generation was not run against a real paid model; model selection was.
- 14 older browser tests were already failing before this work and still fail (for example the options-page section count and storage test); they are unrelated.
- The checks table above also lists earlier failed runs from while the work was in progress; the latest run of each check passed.
