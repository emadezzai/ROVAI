# 013 multi-provider-ai-sdk — feature design

- Feature ID: 013 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 004 (api-key single source), 005 (LLM gateway in background), 010 (unified agent loop — must reach DONE first)
- UI impact: YES (new Providers settings + onboarding step)
- Reverse required: NO

## 1. Current Baseline (verified 2026-11-24)
- Client: `ROVAI/src/shared/llm/client.ts` → `new Anthropic({ baseURL: 'https://api.minimax.io/anthropic', dangerouslyAllowBrowser })`.
- Constants: `ROVAI/src/shared/llm/config.ts` (`MiniMax-M3`, `MiniMax-M2.5-highspeed`, `CONTEXT_WINDOW = 1_000_000`, `THINKING adaptive`).
- LLM call sites (6): `shared/llm/stream.ts:148` (stream, used by agent loop + chat), `background/llm/gateway.ts:112,255`, `shared/llm/followups.ts:118`, `background/autophagy.ts:109`, `background/tools/perplexify-page.ts:164`.
- Anthropic-SDK types imported by 15 files (`shared/llm/types.ts` re-exports `MessageParam`, `ToolUseBlock`, …); history/agent loop are Anthropic-shaped.
- Hard-coded MiniMax model names: `shared/llm/model-router.ts`, `background/llm/gateway.ts:13-14`, `shared/storage/schemas.ts:56`.
- MiniMax-only non-chat services: image `background/tools/generate-image.ts` (`/v1/image_generation`, `image-01`), TTS `shared/voice/tts.ts` (`/v1/t2a_v2`), STT `voice/stt*.ts`.
- Config: `background/llm/config.ts` (`llm.model`, `llm.baseUrl` in `chrome.storage.local`; one key via `api-key.ts`).
- Manifest: `host_permissions: <all_urls>` (cross-origin fetch from the service worker already allowed). No `identity` permission.
- AI SDK on npm today: `ai@7.0.181`; first-party model providers: alibaba, amazon-bedrock, anthropic, assemblyai, azure, baseten, black-forest-labs, bytedance, cartesia, cerebras, cohere, deepgram, deepinfra, deepseek, elevenlabs, fal, fireworks, gateway, gladia, google, google-vertex, groq, heygen, hume, huggingface, klingai, lmnt, luma, minimax, mistral, moonshotai, open-responses, openai, openai-compatible, perplexity, prodia, replicate, revai, togetherai, vercel, voyage, xai, zai.

## 2. Scope
In:
- Every first-party `@ai-sdk/*` model provider above (and new ones on upgrade, via the catalog script).
- `@ai-sdk/openai-compatible` (covers LM Studio, Heroku, Ollama's OpenAI endpoint, Alibaba-compatible, any OpenAI-spec server).
- Community providers listed on ai-sdk.dev that run in a browser/service-worker runtime (e.g. OpenRouter, Ollama, Portkey, Requesty, Zhipu, Sarvam, Cloudflare Workers AI, Voyage, Mixedbread, Soniox, AI/ML API, Aihubmix, Apertis, LangDB, Crusoe, Telnyx, Neon Gateway, ZeroGPU, Interfaze, OLLM, FriendliAI, Spark, Dify, AnthropicVertex, SAP AI Core). The final list is decided per package by the browser-runtime check (R1).
- Slots the app uses: Chat, Agent, Fast, Vision, Image, Speech (TTS), Transcription (STT).
- Official subscription/OAuth logins (phase 2, D-04, D-09): OpenAI Sign in with ChatGPT; OpenRouter and Hugging Face OAuth if confirmed official in T-08.
- Migration of existing MiniMax users.

Out (with reason):
- CLI / local-process providers (owner decision D-09, also impossible in an extension): Claude Code, Codex CLI, Gemini CLI, OpenCode, ACP, MCP Sampling, A2A, `@ai-sdk/harness-*`.
- Unofficial subscription-token reuse (e.g. Codex OAuth token hacks, GitHub Copilot tokens).
- Memory/tool packages that are not model providers: Mem0, Letta, Supermemory, Hindsight, Redis Agent Memory, Upstash AgentKit.
- Claude Pro/Max subscription login (D-05, forbidden by Anthropic).
- Video generation and reranking: no app feature uses them yet. The catalog still shows the capability (YAGNI for slots).
- Rewriting agent history into AI SDK message format (D-07).

## 3. Target shape
```mermaid
flowchart LR
  subgraph Settings
    P[Providers list\nprovider + documented settings + secret]
    S[Slot defaults\nChat · Agent · Fast · Vision · Image · Speech · STT]
  end
  CAT[(provider-catalog.ts\ngenerated: package, factory, settings fields,\nmodel kinds, known model IDs, docs URL)]
  CAT --> P
  P --> REG["registry.ts\ncreateX(settings) per configured provider\n→ createProviderRegistry"]
  S --> RES[resolveSlot(slot) → model]
  REG --> RES
  RES --> AD["adapter.ts\nAnthropic-shaped msgs/tools ⇄ ModelMessage/tool()\nstreamText / generateText"]
  RES --> IMG[generateImage]
  RES --> TTS[generateSpeech]
  RES --> STT[transcribe]
  AD --> STREAM[shared/llm/stream.ts\nsame signature]
  STREAM --> LOOP[AgentTask / chat / gateway / followups]
```
- Seam (D-07): `stream()` and the 5 `messages.create` sites keep their inputs/outputs; only their inside calls the adapter. History, tool registry, agent loop unchanged.
- Capability (D-03): a configured provider shows in a slot iff its instance has the matching method (`languageModel`, `imageModel`, `speechModel`, `transcriptionModel`). The catalog script records this by instantiating each provider with dummy settings at build time; the UI never hard-codes it.

## 4. States
Provider entry:
```mermaid
stateDiagram-v2
  [*] --> draft: Add provider
  draft --> testing: Save (required fields filled)
  testing --> ready: test call OK
  testing --> error: 401/403/network
  error --> testing: edit + retest
  ready --> testing: settings changed
  ready --> [*]: Remove (slots using it fall back)
```
| UI state | Visible | Recovery |
|---|---|---|
| No provider configured | Onboarding "Choose a provider" step; chat input disabled with link | Add provider |
| Provider error | Red badge + provider's own error message | Edit / retest |
| Slot without capable provider | Slot shows "No provider supports images — add one" ; tool not offered to the model | Add provider |
| Model ID unknown | Free-text accepted; warning "not in this provider's known list" | — |
| Chat error at runtime | Existing error block, now naming provider + model | retry / switch model |

## 5. Rules
- R1 Browser runtime: a provider is listed only if its package builds into the MV3 service worker bundle and its smoke call (mocked fetch) runs there. No `import()` at runtime (MV3 service workers forbid it): all included providers are bundled statically.
- R2 Docs fidelity: provider instances are created only with the package's own `create*` factory and settings names exactly as typed in the package (`apiKey`, `baseURL`, `headers`, `resourceName`, `region`, `project`, `location`, …). Provider-specific call options go through `providerOptions[<providerId>]` as documented. No custom HTTP for a provider the SDK covers.
- R3 Capability: slots list only providers/models whose kind matches (D-03). Tools that need a capability (`generate_image`, voice) are offered to the model only when that slot resolves.
- R4 Parity: with MiniMax configured, chat, agent, followups, suggestions, translate, perplexify, autophagy, image, TTS, STT behave as today (same outputs shape, thinking stream, abort ≤500 ms, retry-before-first-token).
- R5 Secrets: each secret stored like the current key (004 single source), never logged, never sent to a host other than that provider's endpoint.
- R6 Migration: on first run after update, an existing MiniMax key + model become provider `minimax` with slots Chat/Agent=`MiniMax-M3`, Fast=`MiniMax-M2.5-highspeed`, Image=`image-01`, Speech=existing voice model. No user action needed.
- R7 OAuth logins: only official third-party flows (D-09), via `chrome.identity.launchWebAuthFlow` + PKCE under each provider's terms. OpenAI SIWC: token stored per user, used only for that user's requests; refresh handled; sign-out revokes locally. Ships only after the owner registers the app with OpenAI.
- R8 Context window and thinking come from the model (catalog or provider response), not the MiniMax constants; thinking is enabled through each provider's documented option and streamed via the SDK's reasoning parts.

## 6. Acceptance Criteria
AC-01: Coverage — Given the generated catalog, When compared to npm `@ai-sdk/*` providers and the ai-sdk.dev community list, Then every model provider is either included or listed in Out with a reason; zero unexplained gaps. [R1 · V2]
AC-02: Docs fidelity — Given any catalog provider, When configured with its documented settings, Then the registry calls that package's `create*` factory with exactly those settings (contract test per provider, mocked fetch shows the documented endpoint/headers). [R2 · V4]
AC-03: Capability routing — Given providers OpenAI (language+image+speech+transcription) and Anthropic (language only), When opening the Image slot, Then only OpenAI models are listed; with no image-capable provider, `generate_image` is not in the tool list. [R3 · V3]
AC-04: Parity — Given MiniMax configured, When the existing unit/integration suites (incl. `agent-loop-formal`) run, Then all pass unchanged; streaming tokens, thinking, tool_use and abort match today; adapter round-trip property holds and a broken variant fails. [R4 · V5]
AC-05: Real switch — Given the dev build with two real keys (MiniMax + one other, e.g. OpenAI), When the user changes the Chat slot and asks a page question and runs an agent task, Then both complete on the new provider (network log shows the new host). [R2, R4 · V3 · screenshots]
AC-06: Migration — Given a profile with the old MiniMax key/model in storage, When the new version starts, Then provider `minimax` exists with the mapped slots and chat works without opening settings; storage before/after snapshot recorded; running it twice changes nothing. [R6 · V5]
AC-07: Official sign-in — Given a provider that publishes an official sign-in (OpenRouter, PKCE), When the user signs in, Then a personal key is stored like any other secret, a cancelled or tampered sign-in stores nothing, and the PKCE request matches the provider's documented format. OpenAI "Sign in with ChatGPT" and Hugging Face need a client id registered by the owner and are a follow-up (scope reduced 2026-11-24, see 01-interview-decisions D-10). [R7 · V4]
AC-08: Secrets — Given configured providers, When security gate + log scan run, Then no secret appears in logs, storage exports, or requests to other hosts. [R5 · V4]

## 7. Non-functional
- Service-worker bundle growth recorded; target ≤ +3 MB minified (all providers bundled). Over target → owner decision, not silent trim.
- First-token latency with MiniMax within 5% of today.

## 8. Owner Summary
Today ROVAI only talks to MiniMax. After this, you open Settings → Providers, add any provider the Vercel AI SDK supports (OpenAI, Claude, Gemini, Alibaba Qwen, DeepSeek, Groq, ElevenLabs, local LM Studio/Ollama, OpenRouter, …) with your own key, filled in exactly like their docs. Then you pick which model does what: chat, agent, quick replies, images, voice. Image and voice options only show providers that can actually do them. Your current MiniMax setup moves over by itself. ChatGPT Plus login comes as a second step once we register the app with OpenAI. Claude Pro/Max login is not possible (Anthropic forbids it); Claude works with an API key. Tools that run programs on your computer (Claude Code, Codex CLI, Gemini CLI) can't run inside a browser extension.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01 | §2, R1 | AC-01 | R1 | V2 |
| D-02 | R2 | AC-02 | R3 | V4 |
| D-02 | R2, R4 | AC-05 | R2 | V3 |
| D-03 | §3, R3 | AC-03 | R2 | V3 |
| D-07 | §3, R4 | AC-04 | R4 | V5 |
| D-06 | R6 | AC-06 | R4 | V5 |
| D-04 | R7 | AC-07 | R3 | V4 |
| — | R5 | AC-08 | R3 | V4 |
