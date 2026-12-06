# 013 multi-provider-ai-sdk — interview decisions

Status: CONFIRMED (owner, 2026-11-24: "اتفقنا … كل الـ providers اللي بيدعمهم الـ SDK … بنفس الطريقة اللي في الـ documentation بالظبط"; implementation model: Sonnet)

## Goal (restated)
1. User goal: ROVAI works with any model/provider the Vercel AI SDK supports, using the user's own credentials, configured exactly as each provider's AI SDK docs describe.
2. Core problem: the app is hard-wired to MiniMax (Anthropic SDK + MiniMax base URL, MiniMax model names, MiniMax-only image/TTS endpoints).
3. Scope: Large.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | Large | Large | — | CONFIRMED | all | — |
| D-01 | Which providers? | "All of them, examples are not a limit" | Every first-party `@ai-sdk/*` model provider + `@ai-sdk/openai-compatible` + every community provider that runs in a browser runtime | CLI/process providers cannot run in a Chrome extension (§2 Out) | CONFIRMED | §2, §5 R1 | AC-01 |
| D-02 | How configured? | "Exactly as the docs say" | Each provider is created with its own documented factory (`createX({...settings})`) and documented settings fields; no hand-rolled HTTP | Provider manifest per provider, settings from docs | CONFIRMED | §5 R2 | AC-02 |
| D-03 | Image / TTS / STT routing | "Automatic by model type" | Capability = which model kinds the provider instance exposes (`languageModel`, `imageModel`, `speechModel`, `transcriptionModel`, `embeddingModel`, `videoModel`); app slots list only capable providers | Detected from the provider object, not hand-written | CONFIRMED | §3, §5 R3 | AC-03 |
| D-04 | ChatGPT Plus / Codex subscription | Wanted | Only via OpenAI's official "Sign in with ChatGPT" program; own-user use only; no token sharing | Separate phase, gated on OpenAI app registration (owner action) | CONFIRMED | §5 R7 | AC-07 |
| D-05 | Claude Pro/Max subscription | Asked | Not offered: Anthropic forbids subscription OAuth tokens in third-party tools. Claude = API key only | — | CONFIRMED | §2 Out | — |
| D-06 | MiniMax | Keep | MiniMax becomes one provider (`@ai-sdk/minimax`), default for existing users; no data/settings loss | Migration of stored key/model | CONFIRMED | §5 R6 | AC-06 |
| D-07 | Internal message format | — | Keep current Anthropic-shaped history inside the app; convert at one seam (`llm/provider` adapter) | Smallest blast radius; agent-loop formal invariants (010) untouched | CONFIRMED (assumption accepted) | §3 | AC-04 |
| D-08 | Implementation model | Sonnet | Action stage implementers run on `sonnet` | — | CONFIRMED | plan | — |
| D-09 | CLI providers / subscription auth | "No CLI. Normal API keys; if a subscription has an official login, support it" | Auth modes: `apiKey` for every provider; `oauth` only where the provider publishes an official third-party OAuth flow (OpenAI Sign in with ChatGPT; candidates to confirm in T-08: OpenRouter PKCE, Hugging Face OAuth). CLI/process providers excluded by owner choice | Generic OAuth mode, one adapter per official flow | CONFIRMED | §2 Out, R7 | AC-07 |
| D-10 | AC-07 scope | — | Only OpenRouter's official sign-in ships in 013. OpenAI Sign in with ChatGPT and Hugging Face OAuth need an owner-registered client id and move to a follow-up | Honest scope cut instead of a permanent waiver | CONFIRMED (reported to owner) | §5 R7 | AC-07 |
