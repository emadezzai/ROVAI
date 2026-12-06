# 009 persist-runtime-state — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-05, AD-06, AD-07, AD-11 · Upstream: 006 (conversationId + `streams.ts`)

## 1. Topology
```mermaid
flowchart TD
  subgraph SW boot (sw.ts top-level, next to resumeInterruptedTasks :34)
    B1[recoverRuntime()] --> O[storage.session overlay:* → stopOverlay(tab) if owner stream/task not alive]
    B1 --> F[storage.session inflight:* → broadcast ERROR interrupted → remove marker]
  end
  subgraph USER_ASK
    H{history cache has convId?} -- no --> R[getConversation(convId) IndexedDB → text-only, last 40]
    H -- yes --> U[use cache]
  end
  S[streams.start] --> K[keepalive.acquire('chat:'+convId)]
  S --> M[storage.session inflight:convId]
  FIN[finally] --> K2[keepalive.release] & M2[remove inflight] 
```

## 2. Caller usage sketch
```ts
// handlers/chat.ts USER_ASK
const history = await chatHistory.get(conversationId, { isolated });     // background/chat/history.ts
await inflight.mark(conversationId);  keepalive.acquire(`chat:${conversationId}`);
try { ... } finally { await inflight.clear(conversationId); keepalive.release(`chat:${conversationId}`); }

// background/handlers/overlay.ts startOverlay/stopOverlay
await persistOverlay(tabId, { owner: conversationId ?? taskId, createdAt });   // storage.session overlay:<tabId>
```

## 3. Candidates
| | C1: persist SW history Map to `storage.session` | C2: IndexedDB conversations as truth, SW cache (winner) |
|---|---|---|
| New store | yes (10 MB quota, images risk) | no — UI already saves (`shared/storage/conversations.ts:4`) |
| Survives browser restart | no | yes |
| Tool plumbing kept | yes | no (text-only, same as today's client rehydrate) |
| Red flags | duplicate source of truth | none |
Winner C2 (D-01). Overlay/inflight markers are tiny → `storage.session` is right for them.

## 4. Contracts
`ROVAI/src/background/chat/history.ts` (new):
```ts
export async function get(convId: string, o: { isolated: boolean; question: string }): Promise<GenericMessage[]>;
// isolated → []; cache hit → cache; miss → getConversation(convId) messages filter(!hidden && !ephemeral && role in user|assistant && content.trim()) .slice(-40); drop trailing user msg equal to `question`
export function append(convId: string, msgs: GenericMessage[]): void;
export function forget(convId: string): void;
```
`ROVAI/src/background/agent/keepalive.ts`: change to ref-counted `acquire(key)` / `release(key)` (keep `startKeepalive/stopKeepalive` as thin wrappers used by `state.ts:64-77` or migrate those callers).
`ROVAI/src/background/recovery.ts` (new): `recoverRuntime()`:
- overlay keys `overlay:<tabId>` → `{owner, createdAt}`; if `owner` not in `streams` and not in `state.agentInstances` (AgentTask resume runs first — call `recoverRuntime()` AFTER `resumeInterruptedTasks()` resolves) → `stopOverlay(tabId)` (`ROVAI/src/background/handlers/overlay.ts:93`) and remove key.
- inflight keys `inflight:<convId>` → `{startedAt, tabId}`; broadcast `{type: MSG.ERROR, conversationId, payload:{code:'interrupted'}}`; remove key. If no UI is connected the broadcast falls back to runtime message (state.ts:150); UI ALSO checks on mount: new message `CHAT_INFLIGHT_STATUS {conversationId}` → `{interrupted:boolean}` so a panel opened later shows the state.
Payload change: `USER_ASK.payload.history` removed (sidecar `App.tsx:~606-615,629`, NTP `ntp/ipc.ts:106-120`); chat.ts `:791-820` rehydrate block deleted.
Storage hygiene: values in `storage.session` are small JSON; no `data:` URLs (AC-05).

## 5. UI contract
- Sidecar/NTP handle `ERROR{code:'interrupted'}` for their conversation: stop streaming state, keep partial text, show "Answer interrupted" + Retry (resends last user question). `data-testid="stream-interrupted"`, `stream-retry`.
- On mount / conversation switch: send `CHAT_INFLIGHT_STATUS`.

## 6. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| DoS (user lockout) | orphan input barrier | page unusable after SW death | boot cleanup | AC-02 |
| Info disclosure | storage.session | session storage readable by content scripts? (default access level TRUSTED_CONTEXTS → no) | keep default access level; do not call `setAccessLevel` | AC-05 |
| Tampering | IndexedDB conv history | — same-origin extension only | n/a | — |

## 7. Budgets
History rebuild ≤50 ms for 40 msgs (unit timing with fake-indexeddb, assert < 200 ms in CI to avoid flakiness). `storage.session` total < 1 MB.

## 8. Constitution
- Art. II.3 — storage changes proven by before/after readback (AC-02, AC-05).
- Art. III.1 — no new store technology.

## 9. YAGNI cuts
No mid-stream resume (010 makes it possible later), no persistence of ports/activeTasks, no history compression.
