# 007 ipc-sender-trust — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-01, AD-02, AD-09, AD-10, AD-11 · Upstream: 004 (key IPC exists), 005 (`llm` category exists)

## 0. Threat reality (read first)
Chrome already blocks ordinary web pages from `chrome.runtime.sendMessage` to ROVAI (only `externally_connectable` origins can, and no `onMessageExternal` listener exists). The real exposure is **confused deputy**: ROVAI's own content scripts run inside hostile pages, read attacker DOM, and forward data/clicks to privileged handlers with full power. Controls below shrink what a content-script message can do, and stop page JS from forging the user gestures that trigger asks.

## 1. Topology
```mermaid
flowchart TD
  CS[content scripts<br/>content.ts, events.ts, selection.ts, transcript.ts, linkedin-study.ts, screenshot-tool.ts, overlay-view.ts] --> SW
  EP[extension pages<br/>sidecar, ntp, options, onboarding, overlay iframe, inline iframe, voice offscreen] --> SW
  SW[sw.ts onMessage] --> T{classifySender}
  T -- extension --> RT[route by category]
  T -- content --> AL{CONTENT_ALLOWLIST[type]}
  AL -- missing --> F[ok:false forbidden]
  AL -- schema --> Z{zod.safeParse}
  Z -- fail --> I[ok:false invalid-payload]
  Z -- ok --> RT
  CS -. "runtime broadcast also reaches pages" .-> SC[sidecar runtimeListener App.tsx:892]
  SC --> G{sidecar guard}
```

## 2. Caller usage sketch
```ts
// sw.ts
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const gate = gateMessage(msg, sender);            // shared/ipc/trust.ts
  if (!gate.ok) { sendResponse(gate); return false; }
  if (gate.senderClass === 'extension' && msg.type === MSG.SIDECAR_READY && sender.tab?.id != null) setSidecar(sender.tab.id);
  return route(gate.msg, sender, sendResponse);
});
```

## 3. Candidates
| | C1: per-handler `if (isContent(sender)) return` | C2: router gate + allowlist (winner) |
|---|---|---|
| Default | allow (opt-out per handler) | deny |
| Red flags | scattered, easy to forget (12 handlers) | none |
| Test seam | 12 handlers | 1 pure function `gateMessage` |
Winner C2. Principles: default-deny, single choke point, pure testable core.

## 4. Contracts
`ROVAI/src/shared/ipc/trust.ts` (new, pure, no chrome globals except `chrome.runtime.id` passed in):
```ts
export type SenderClass = 'extension' | 'content';
export function classifySender(sender: chrome.runtime.MessageSender, extId: string): SenderClass;
// extension ⇔ sender.id === extId && typeof sender.url === 'string' && sender.url.startsWith(`chrome-extension://${extId}/`)
// (iframes like overlay/inline have sender.tab set but url is chrome-extension:// → extension)
export const CONTENT_ALLOWLIST: Record<string, z.ZodTypeAny>;
export function gateMessage(msg: unknown, sender, extId = chrome.runtime.id):
  | { ok: true; senderClass: SenderClass; msg: { type: string; payload?: unknown } }
  | { ok: false; code: 'forbidden' | 'invalid-payload'; message?: string };
```
Initial `CONTENT_ALLOWLIST` (from verified call sites; executor re-greps `chrome.runtime.sendMessage` in `ROVAI/src/content/**` and adds any missing):
| Type | Sender file | Schema sketch |
|---|---|---|
| `USER_SELECTION_CAPTURED` | `content/selection.ts:50` | `{text:string≤20000, url?:string, title?:string, rect?:object}` passthrough-free |
| `SCREENSHOT_REGION` | `content/screenshot-tool.ts:69`, `content/actions/screenshot.ts:39` | `{x,y,width,height:number≥0, dpr?:number}` |
| `CONTEXT_ASK` | `content/transcript.ts:336` | `{prompt:string≤8000, ...existing fields}` |
| `ROVAI_OPEN_SIDECAR` | `content/transcript.ts:310`, `content/linkedin-study.ts:257,547` | no payload |
| `STUDY_VIDEO` / `STUDY_COURSE` / `STUDY_SECTION` | `content/transcript.ts:690`, `content/linkedin-study.ts:307,601` | existing payload types, length-capped |
| `VIDEO_TRANSCRIPT_RES` / `COURSE_TRANSCRIPT_RES` | content replies | segments array ≤5000 |
| `GET_OVERLAY_STATE` | `content/events.ts:73` | none |
| `BROWSER_TASK_PAUSE_RESUME` | `content/overlay-view.ts:64` | `{paused:boolean}` |
Everything else (`SETTINGS_*`, `START_AGENT`, `LLM_*`, `USER_ASK`, `MCP_*`, `TAB_*`, …) → `forbidden` for content.
- Note `STUDY_SECTION` is not in `MSG`/`MSG_CATEGORIES` today (router returns unknown; sidecar consumes the broadcast directly). Add it to `MSG` + `chat` category per AD-02 and allowlist.
- Ports (`ROVAI/src/background/ports.ts:10`): reject `onConnect` when `classifySender(port.sender) !== 'extension'` (disconnect immediately).

## 5. Other fixes
- `ROVAI/src/background/sw.ts:44-48`: remove blanket `setSidecar(sender.tab.id)`; set only on trusted `SIDECAR_READY`/`SIDECAR_OPEN` (verify which the sidecar actually sends over `runtime` vs port; ports path `ports.ts:29` stays).
- `ROVAI/src/background/handlers/agent.ts:50,112,147`: delete `apiKey: payload.apiKey`, use `getLLMConfig()` (004).
- `ROVAI/src/manifest.json:53-57`: delete `externally_connectable`. `:87-92` WAR: keep `src/overlay/*`, `src/inline/*` (iframed into pages — executor confirms inline is iframed; if not, drop it), drop `src/sidecar/*` and `src/voice/*` unless a grep proves a page-context `getURL` use.
- Sidecar guard (`ROVAI/src/sidecar/App.tsx:892`): stream events (`ASSISTANT_TOKEN`, `ASSISTANT_DONE`, `TOOL_*`, `PAGE_*`, `ERROR`, `CALL_TOOL`) accepted only when `sender.tab == null` (SW origin); content-origin asks (`CONTEXT_ASK`, `STUDY_*`, `INLINE_ASK`) still accepted (legit) — their integrity comes from the gesture check below.
- Gesture integrity: in `content/transcript.ts` and `content/linkedin-study.ts` click handlers that send `CONTEXT_ASK`/`STUDY_*`, return early when `!event.isTrusted` (page JS can `.click()` ROVAI's injected buttons). Same pattern exists in `content/barrier.ts:65`.

## 6. Threat model (STRIDE)
| Threat | Entry | Abuse case | Control | Verified by |
|---|---|---|---|---|
| Elevation | content → `SETTINGS_API_KEY_SET`, `START_AGENT`, `LLM_*` | compromised/confused content script reconfigures or drives agent | default-deny allowlist | AC-01 |
| Tampering | allowlisted payloads | oversized/odd shapes crash handlers | zod caps | AC-03 |
| Spoofing | page `.click()` on ROVAI buttons | page triggers agent ask with its prompt | `isTrusted` guard | AC-02 (+ interrogate probe) |
| Spoofing | content forges `ASSISTANT_TOKEN` to sidecar | fake answer text | sidecar requires SW origin for stream events | AC-02 probe |
| Tampering | `START_AGENT.apiKey` | redirect billing / exfil prompts | ignore payload key | AC-05 |
| Info disclosure | WAR `src/sidecar/*` framed by any site | clickjacking chat UI | WAR minimized | AC-06 |
| Elevation | `externally_connectable` localhost | future listener exposes API to any local server | removed | AC-06 |
| Repudiation | rejected msgs | no trace | `log.warn(type, origin)` no payload | AC-01 log assertion |
| DoS | message flood | — | out of scope | — |

## 7. Budgets
`gateMessage` ≤0.2 ms (pure object lookup + zod on small payloads).

## 8. Constitution
- Art. I.2 — honored: zod at the content trust boundary.
- Art. III.2 — all types live in `shared/ipc/types.ts` (AD-02).

## 9. YAGNI cuts
No zod for trusted-sender messages now; no rate limiting; no message signing.
