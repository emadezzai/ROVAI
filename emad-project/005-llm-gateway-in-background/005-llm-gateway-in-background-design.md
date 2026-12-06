# 005 llm-gateway-in-background — feature design

- Feature ID: 005 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 004 (single key reader) · Downstream: 008 (lint boundary)
- UI impact: YES (suggestion chips, Translate button, Options key test — behavior unchanged, path changed)
- Reverse required: NO

## 1. Current Baseline (verified)
- `ROVAI/src/sidecar/lib/llmSuggestions.ts:41-53` builds client with `settings.apiKey` (used by `ROVAI/src/sidecar/hooks/usePageContext.ts:4`).
- `ROVAI/src/sidecar/lib/pageTranslate.ts:146-155` same (used by `ROVAI/src/sidecar/components/Header.tsx:4`).
- `ROVAI/src/options/sections/Model.tsx:53` raw `fetch` to `api.minimax.io/anthropic/v1/messages`.
- `ROVAI/src/options/sections/Diagnostics.tsx:69,78` raw `fetch` HEAD + POST.
- Existing message `TRANSLATE_PAGE` already in `ROVAI/src/shared/ipc/types.ts` (content side); reuse naming style.
- Preserve: suggestion/translate output format. Avoid: streaming changes. Risk: sidecar timing (suggestions on page load).

## 2. Scope
In: 4 call sites → IPC; delete UI-side client creation; lint rule.
Out: new features, caching, rate limiting (later).

## 3. Target shape
```mermaid
sequenceDiagram
  participant UI as Sidecar / Options
  participant SW as Background gateway
  participant API as MiniMax API
  UI->>SW: LLM_SUGGEST_PAGE {url,title,text}
  SW->>SW: getApiKey() (004)
  SW->>API: messages.create
  API-->>SW: result
  SW-->>UI: {ok:true, suggestions} | {ok:false, code:'no-key'|'auth'|'network'|'rate'}
```
New messages (in `chat`/`settings` categories): `LLM_SUGGEST_PAGE`, `LLM_TRANSLATE_TEXT`, `LLM_TEST_KEY`, `LLM_DIAGNOSTICS`. Response shape `{ok, data?, code?, message?}`.

## 4. UI states (unchanged visuals; error copy unified)
| State | Trigger | Visible UI | Actions | Side effect | Recovery |
|---|---|---|---|---|---|
| Loading | request sent | existing spinners | cancel where present | IPC | — |
| Empty | no suggestions | chips hidden | — | — | — |
| Success | ok | chips / translated text / "Key works" | use | — | — |
| No key | code `no-key` | "Add your API key in Settings" + link | open Options | — | link |
| Auth error | code `auth` | "Key rejected" | re-enter | — | Options |
| Network | code `network` | "Can't reach the AI service" | retry | — | retry |
| In-flight | double click | button disabled | — | — | — |
| Keyboard | Tab | focus ring, `aria-live` for result | — | — | — |

## 5. Rules
- R1: No file under `sidecar/ ntp/ options/ onboarding/ overlay/ inline/ pdf/ content/` imports `@anthropic-ai/sdk` or `shared/llm/client` (D-03).
- R2: `LLM_TEST_KEY` never persists the candidate key; response contains no key.
- R3: Background maps SDK errors to the 4 codes in one function.

## 6. Acceptance Criteria
AC-01: Suggestions via gateway — Given a configured key, When the sidecar opens on a page, Then suggestion chips render and the network request originates from the service worker. [R2 · V3 · Playwright + screenshot]
AC-02: Translate via gateway — Given a page, When user clicks Translate, Then text translates and no sidecar code calls the API. [R2 · V3]
AC-03: Options key test & diagnostics — Given a valid/invalid key, When user clicks Test, Then "Key works" / "Key rejected" shows. [R2 · V3]
AC-04: Boundary enforced — Given a planted import of `@anthropic-ai/sdk` in `sidecar/`, When `npm run lint` runs, Then it fails. [R1 · V2]
AC-05: UI bundle clean — Given `npm run build`, When sidecar/options chunks are scanned, Then they contain no `api.minimax.io` string. [R1 · V2]

## 7. Non-functional
- Added latency ≤10 ms per call [ASSUMPTION]. Cost unchanged.

## 8. Owner Summary
Nothing looks different. Behind the scenes, only the extension's background part talks to the AI, so your key stays in one protected place and errors read the same everywhere. Proof: screenshots of chips/translate/key test + a lint check that blocks regressions.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01 | §3 | AC-01, AC-02 | R2 | V3 |
| D-02, D-04 | §3 | AC-03 | R2 | V3 |
| D-03 | §5 | AC-04, AC-05 | R1 | V2 |
