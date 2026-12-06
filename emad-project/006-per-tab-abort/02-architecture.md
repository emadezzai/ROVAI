# 006 per-tab-abort — Architecture & Contracts (concurrent, conversation-scoped streams)

Status: CONFIRMED · Inherits: spine AD-01, AD-02, AD-05, AD-06, AD-07 · Downstream: 009, 010

## 1. Topology
```mermaid
flowchart LR
  SC[sidecar App.tsx handleSend :485-640] -- "USER_ASK {conversationId, tabId, ...}" --> CH[handlers/chat.ts USER_ASK :558]
  NTP[ntp/ipc.ts askAssistant :106] -- "USER_ASK {conversationId, ...}" --> CH
  CH --> ST[background/chat/streams.ts]
  ST --> M1[(Map convId → {controller, tabs:Set})]
  ST --> M2[(Map tabId → convId lease)]
  CH -- "broadcast('sidecar', {..., conversationId})" --> SC & NTP
  SC -- "USER_CANCEL {conversationId}" --> CH
```

## 2. Caller usage sketch
```ts
// handlers/chat.ts USER_ASK
const started = streams.start(conversationId);                // aborts previous stream of same conv
if (!started.ok) return { ok: false, code: 'too-many-streams' };
const { signal } = started;
try {
  if (!streams.lease(tabId, conversationId)) return toolError('tab-busy');   // before mounting overlay
  ...
} finally {
  for (const t of streams.release(conversationId)) { stopOverlay(t); detachTabDebugger(t); }
}
// sidecar
if (msg.conversationId !== conversationIdRef.current) return;   // replaces isForThisTab
```

## 3. Candidates
| | C1: Map keyed by tabId | C2: Map keyed by conversationId + tab leases (winner) |
|---|---|---|
| Fit with UI | wrong: panel thread is bound to panel, not tab (`App.tsx:104-108`); NTP drives background tabs | matches UI model |
| Tab conflicts | implicit | explicit lease |
| Red flags | hidden coupling tab↔thread | none |
Winner C2. Principles: model the real identity; make conflicts explicit.

## 4. Contracts
`ROVAI/src/background/chat/streams.ts` (new, pure except AbortController):
```ts
export const MAX_STREAMS = 3;
export function start(convId: string): { ok: true; signal: AbortSignal } | { ok: false; code: 'too-many-streams' };
export function cancel(convId: string): boolean;                 // true if a stream was aborted
export function finish(convId: string, signal: AbortSignal): void; // no-op if a newer stream replaced it
export function lease(tabId: number, convId: string): boolean;   // false if another conv holds tabId
export function release(convId: string): number[];               // returns tabIds freed
export function owner(tabId: number): string | undefined;
export function count(): number;
export function _resetForTests(): void;
```
Re-ask in same conv: `start` aborts old controller first and does NOT count it toward the cap.
IPC changes (`ROVAI/src/shared/ipc/types.ts`; payload types documented in `ROVAI/src/shared/ipc/`):
- `USER_ASK.payload.conversationId: string` (required). Sidecar: if `state.conversationId` is null, create one via existing store action before sending (`ROVAI/src/sidecar/state/store.ts`). NTP: `conversationIdRef.current` (`ROVAI/src/ntp/App.tsx:88-93`) passed into `askAssistant` (`ROVAI/src/ntp/ipc.ts:106`).
- `USER_CANCEL.payload.conversationId: string` (required; missing → `{ok:false, code:'invalid-payload'}`).
- All 14 `broadcast('sidecar', …)` in `ROVAI/src/background/handlers/chat.ts` add top-level `conversationId`. `tabId` stays.
- New error event: `{type: MSG.ERROR, conversationId, payload:{code:'too-many-streams'|'tab-busy', message}}`.
Overlay pause (`ROVAI/src/background/ports.ts:42-52`) toggles ALL overlays today → change to the overlay of the sender's tab only (port.sender.tab.id), else concurrent streams pause each other.
`waitWhileOverlayPaused` (`chat.ts:61-67`) unchanged (already per tab).

## 5. UI contract
- `ROVAI/src/sidecar/App.tsx:126` `isForThisTab` → `isForThisConversation(m) = m.conversationId === conversationIdRef.current` (events without id are dropped and logged in dev).
- Same filter in NTP stream handler (`ROVAI/src/ntp/ipc.ts:99` onEvent consumer).
- Cancel: `ROVAI/src/sidecar/App.tsx:718-719,1042` and `ROVAI/src/sidecar/ipc.ts:50` send `{conversationId}`.
- Cap message (design §4) rendered via existing error block; `data-testid="stream-cap-error"`.

## 6. Concurrency model (for V5)
State: `streams: Map<conv, ctrl>`, `leases: Map<tab, conv>`. Invariants:
- I1: `count() ≤ 3`.
- I2: every lease's conv is a live stream.
- I3: `cancel(a)` never changes `streams.get(b)` for b≠a.
- I4: after `release(a)`, no lease maps to `a`.
- I5: `finish(a, oldSignal)` after a re-ask does not delete the new stream.
Proof: exhaustive state exploration test (all interleavings of start/cancel/finish/lease/release over 3 convs × 2 tabs, depth ≤8) asserting I1–I5, plus a broken variant (finish without signal check) that the test catches (`emad-formal-verification`).

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| DoS | many USER_ASK | cost blow-up | cap 3 | AC-04 |
| Tampering | USER_CANCEL with other conv id | cancel someone else's chat | same user, same extension; acceptable; content senders blocked by 007 | 007 AC-01 |
| Elevation | two streams on one tab | conflicting clicks | lease | AC-05 |

## 8. Budgets
Registry ops O(1); no added latency. Max 3 concurrent LLM streams.

## 9. Constitution
- Art. III.2 — payload changes typed in `shared/ipc`.
- Art. IV.2 — global-abort bug fixed test-first (AC-02 red on old code).

## 10. YAGNI cuts
No queue, no per-stream budget, no UI list of running streams (History drawer unchanged).
