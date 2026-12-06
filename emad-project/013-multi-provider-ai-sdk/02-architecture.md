# 013 multi-provider-ai-sdk — Architecture & Contracts

Status: CONFIRMED · Upstream: 004, 005, 010 (must be DONE before T-03) · Design: `013-multi-provider-ai-sdk-design.md`

## 1. Modules (new, all under `ROVAI/src/background/llm/providers/`)
| File | Responsibility | Depth note |
|---|---|---|
| `catalog.generated.ts` | Generated data: `{ id, npm, factory, settings: Field[], kinds: Kind[], knownModels: Record<Kind,string[]>, docsUrl, browserOk }[]` | Never edited by hand |
| `factories.ts` | Static map `id → create*` import (MV3: no runtime `import()`) | Only file that imports provider packages |
| `store.ts` | `ProviderEntry[]` + `SlotMap` in `chrome.storage.local`; secrets through the 004 key store | Zod schema in `shared/storage/schemas.ts` |
| `registry.ts` | `getRegistry()` → `createProviderRegistry({ [entry.id]: factories[entry.provider](entry.settings) })`, cached, rebuilt on store change | — |
| `slots.ts` | `resolveSlot(slot): { model, providerId, modelId } \| null`; `capableEntries(kind)` | Small interface, hides registry |
| `adapter.ts` | `toModelMessages(MessageParam[])`, `toAiTools(Tool[])`, `fromStreamResult(...) → Anthropic.Message` shape | The only translation seam (D-07) |
| `migrate.ts` | One-shot MiniMax migration (R6), idempotent, flag `providers.migrated=1` | — |

Script: `ROVAI/scripts/gen-provider-catalog.mjs` — reads installed `@ai-sdk/*` + allowlisted community packages, instantiates each `create*({apiKey:'x', ...required dummies})`, records which of `languageModel|imageModel|speechModel|transcriptionModel|embeddingModel|videoModel|rerankingModel` exist, parses `*ModelId` string-literal unions from `.d.ts` for `knownModels`, parses the `*ProviderSettings` interface for `settings` (name, optional, JSDoc → label/help). `browserOk` set from `providers.allowlist.json` + R1 bundle smoke.

## 2. Contracts
```ts
type Kind = 'language'|'image'|'speech'|'transcription'|'embedding'|'video'|'reranking';
type Slot = 'chat'|'agent'|'fast'|'vision'|'image'|'speech'|'transcription';
const SLOT_KIND: Record<Slot, Kind> = { chat:'language', agent:'language', fast:'language', vision:'language', image:'image', speech:'speech', transcription:'transcription' };

interface ProviderEntry { id: string /* user label slug, unique */; provider: string /* catalog id */; settings: Record<string,string|undefined> /* non-secret */; secretRef?: string; auth: 'apiKey'|'oauth'; status: 'draft'|'ready'|'error'; lastError?: string }
interface SlotMap { [s in Slot]?: { entryId: string; modelId: string; providerOptions?: Record<string,unknown> } }
```
- `stream()` signature in `shared/llm/stream.ts` UNCHANGED. Inside: `resolveSlot(params.slot ?? 'chat')` (or explicit `model` = `entryId:modelId`) → `streamText({ model, system, messages: toModelMessages(...), tools: toAiTools(...), maxOutputTokens, abortSignal, providerOptions })`; map `text-delta`→`onToken`, `reasoning-delta`→`onThinking`, `tool-call`→`onToolUse` (as `ToolUseBlock` with original `id`); return Anthropic-shaped `Message` (`stop_reason` mapped: `stop→end_turn`, `tool-calls→tool_use`, `length→max_tokens`).
- Tools: `tool({ description, inputSchema: jsonSchema(input_schema) })` with NO `execute` → SDK returns tool calls, the existing executor runs them (loop ownership stays in AgentTask). `stopWhen` not used.
- Retry: keep current retry-before-first-token wrapper; set SDK `maxRetries: 0` to avoid double retry.
- `messages.create` sites (gateway ×2, followups, autophagy, perplexify) → `generateText` via one helper `complete({ slot, system, messages, maxTokens, signal })` in `adapter.ts`.
- Image: `generate_image` tool → `generateImage({ model: registry.imageModel(...), prompt, aspectRatio })`; keep `[[shot:N]]` output contract.
- TTS: `shared/voice/tts.ts` → `generateSpeech({ model: speech slot, text, voice })`; STT: `transcribe({ model: transcription slot, audio })`. Voice-specific provider options pass through `providerOptions`.
- Thinking (R8): per-provider documented option table in `adapter.ts` keyed by catalog id (`anthropic: { thinking:{type:'enabled',budgetTokens} }`, `openai: { reasoningEffort }`, `google: { thinkingConfig }`, `minimax`: as its docs) — only when `enableThinking`.
- Context window: `knownModels` metadata if present, else conservative 128k default; replaces `CONTEXT_WINDOW` usage.
- Errors: `toGatewayError` extended to read `APICallError.statusCode` (AI SDK) in addition to `status`.

## 3. UI
- Options → new section `Providers.tsx` replaces `Model.tsx`: list entries (status badge), Add (pick from catalog, searchable; form fields generated from `settings`; secret field), Test (1-token `generateText`), Remove. Slot table: per slot a select of `capableEntries(kind)` × model (combobox: `knownModels[kind]` + free text).
- Onboarding `ApiKey.tsx` → "Choose provider": MiniMax preselected (keeps today's path), "More providers" opens the catalog.
- Header model picker (`sidecar/components/Header.tsx`) lists Chat-slot candidates across ready entries.
- `model-router.ts` Auto: `fast` slot vs `chat` slot instead of MiniMax names (same heuristic).

## 4. Data & migration
| Before (storage) | After |
|---|---|
| api key (004 store) | secret `minimax` |
| `llm.model`, settings.model | `slots.chat/agent.modelId` |
| `llm.baseUrl` | `entries[minimax].settings.baseURL` only if non-default |
Idempotent; old keys kept read-only for one release (rollback safety). Evidence: `evidence.py` storage before/after snapshot.

## 5. Dependencies
Add: `ai@^7`, all catalog `@ai-sdk/*` packages pinned to the versions the catalog was generated from, allowlisted community packages. Remove `@anthropic-ai/sdk` runtime use; keep it as a type-only devDependency until history types are owned locally (follow-up, not this feature).
Manifest: add `identity` permission only in T-08.

## 6. Risks
| ID | Risk | Mitigation |
|---|---|---|
| R1 | A provider package uses Node APIs and breaks the SW bundle | `browserOk` gate + bundle smoke test per provider (AC-01) |
| R2 | Missing a provider | Catalog coverage test vs npm + docs list (AC-01) |
| R3 | Message/tool translation loses data (images, tool_result errors, thinking signatures) | Adapter round-trip property tests + 010 formal suite unchanged (AC-04) |
| R4 | Secret leakage / wrong host | R5 checks, AC-08 |
| R5 | Bundle size | measured in T-07, owner decides if over target |
