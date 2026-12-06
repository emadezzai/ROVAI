# 005 llm-gateway-in-background — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-01, AD-02, AD-03, AD-06, AD-09, AD-10, AD-11 · Upstream: 004 (must be merged; ship 004+005 together)

## 1. Topology
```mermaid
flowchart LR
  subgraph UI
    PC[sidecar/hooks/usePageContext.ts:70] -- LLM_SUGGEST_PAGE --> R
    HD[sidecar/components/Header.tsx:86] -- LLM_TRANSLATE_PAGE / CANCEL --> R
    MD[options/sections/Model.tsx handleTestConnection] -- LLM_TEST_KEY --> R
    DG[options/sections/Diagnostics.tsx] -- LLM_DIAGNOSTICS --> R
  end
  R[ipc-router → handlers/llm.ts] --> GW[background/llm/gateway.ts]
  GW --> CFG[background/llm/config.ts getLLMConfig]
  GW --> SDK[shared/llm/client.ts createLLMClient]
  SDK --> API[(MiniMax)]
```

## 2. Caller usage sketch
```ts
// sidecar/hooks/usePageContext.ts
const r = await sendToSW<Suggestion[]>({ type: MSG.LLM_SUGGEST_PAGE, payload: { locale, title, url, text, selection } });
if (r.ok) setSuggestions(r.data); else if (r.code === 'no-key') showAddKeyHint();

// sidecar/components/Header.tsx
const r = await sendToSW({ type: MSG.LLM_TRANSLATE_PAGE, payload: { tabId } });   // resolves when page translated
// Stop button:
await sendToSW({ type: MSG.LLM_TRANSLATE_CANCEL, payload: { tabId } });
```

## 3. Candidates
| | C1: generic `LLM_COMPLETE {prompt}` proxy | C2: intent messages (winner) |
|---|---|---|
| Surface | 1 message, UI still owns prompts & parsing | 4 messages, background owns prompts |
| Red flags | pass-through; any extension page/content (pre-007) gets free-form LLM | none |
| Security | open LLM relay | bounded intents |
Winner C2: deep module (prompt + parse + key + errors behind one call). Principles: deep modules, least privilege.

## 4. Contracts (category `llm` — add new category list `llm: [...]` to `MSG_CATEGORIES` and `llm` entry in `ROVAI/src/background/ipc-router.ts` handlers map)
| Type | Payload (zod) | Response data |
|---|---|---|
| `LLM_SUGGEST_PAGE` | `{locale:'ar'|'en', title?:string≤500, url?:string≤2000, text?:string≤20000, selection?:string≤5000}` | `Suggestion[]` |
| `LLM_TRANSLATE_PAGE` | `{tabId:int}` | `{translated:number}` |
| `LLM_TRANSLATE_CANCEL` | `{tabId:int}` | `{}` |
| `LLM_TEST_KEY` | `{key?:string 10..500, model?:string≤100}` (key omitted → stored key) | `{status:number}` |
| `LLM_DIAGNOSTICS` | none | `{reachable:boolean, status?:number, latencyMs:number}` |
Errors: `no-key`, `auth` (401/403), `rate` (429), `network` (fetch/timeout), `invalid-payload`. One mapper `toGatewayError(err)` in `gateway.ts`.

## 5. Module layout
- New `ROVAI/src/background/llm/gateway.ts`: `suggestPage(ctx)`, `translatePage(tabId, signal)`, `testKey(key?, model?)`, `diagnostics()`, `toGatewayError()`. Bodies moved from `ROVAI/src/sidecar/lib/llmSuggestions.ts` (prompt + parse), `ROVAI/src/sidecar/lib/pageTranslate.ts` (whole flow incl. content messaging — background already has `chrome.tabs` / `sendToTab`), `Model.tsx:40-75`, `Diagnostics.tsx` fetch blocks.
- New `ROVAI/src/background/handlers/llm.ts`: zod parse → gateway → envelope. Translate abort controllers `Map<tabId, AbortController>`.
- Delete `ROVAI/src/sidecar/lib/llmSuggestions.ts` and `ROVAI/src/sidecar/lib/pageTranslate.ts` (keep any pure helpers used elsewhere by moving to `ROVAI/src/shared/`).

## 6. UI contract
States per design §4; sidecar/options visuals unchanged. Copy for codes: `no-key` "Add your API key in Settings", `auth` "Key rejected", `network` "Can't reach the AI service", `rate` "Too many requests, try again shortly".

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Elevation | `LLM_*` from content script | page spends user's quota | 007 allowlist excludes `LLM_*` | 007 AC-01 |
| Info disclosure | `LLM_TEST_KEY` response | key echoed | response has status only | AC-03 unit |
| DoS | huge `text` | token blow-up | zod length caps | handler unit test |
| Tampering | prompt injection via page text | — (pre-existing) | unchanged; out of scope | — |

## 8. Budgets
IPC overhead ≤10 ms p95 (not separately measured; covered by e2e timing log). Payload caps as §4.

## 9. Constitution
- Art. III.3 — honored: UI surfaces no longer call LLM.
- Art. I.2 — zod at the IPC boundary.
- Art. III.1 — no new deps.

## 10. YAGNI cuts
No caching, no rate limiter, no streaming for suggestions/translate.
