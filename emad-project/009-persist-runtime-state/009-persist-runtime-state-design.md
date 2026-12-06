# 009 persist-runtime-state — feature design

- Feature ID: 009 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 006 (conversationId keys + stream registry)
- UI impact: YES (new "Answer interrupted — retry" state)
- Reverse required: NO

## 1. Current Baseline (verified)
- In-memory history `ROVAI/src/background/handlers/chat.ts:75-85`; code admits SW recycle loss and patches with client resend `:791-800`.
- In-memory runtime maps `ROVAI/src/background/state.ts:47-62` (`activeTasks`, `activeOverlays`, `agentInstances`, `ports`).
- Keepalive only for AgentTask: `ROVAI/src/background/state.ts:64-68`; chat path never calls it.
- AgentTask already checkpoints to `storage.session` (`ROVAI/src/background/agent/checkpoint.ts:19`) and resumes (`ROVAI/src/background/agent/resume.ts`) — preserve.
- Conversations persisted in IndexedDB by UI: `ROVAI/src/shared/storage/conversations.ts:4-13`.
- Risk: input barrier (overlay) left on a page after SW death = user can't click the page.

## 2. Scope
In: history cache-miss rebuild from IndexedDB, overlay orphan cleanup, in-flight markers, chat keepalive.
Out: resuming a half-finished chat stream (needs 010), persisting ports.

## 3. Target shape
```mermaid
sequenceDiagram
  participant SW as SW (boot)
  participant S as storage.session
  participant T as Tabs
  participant UI as Sidecar/NTP
  SW->>S: read overlay:* and inflight:*
  loop each overlay without live owner
    SW->>T: stopOverlay(tabId) (remove barrier)
  end
  loop each inflight convId
    SW-->>UI: ERROR {conversationId, code:'interrupted'}
  end
  Note over SW: later USER_ASK(convId) cache miss → read IndexedDB conversation → rebuild text history
```

## 4. UI states
| State | Trigger | Visible UI | Actions | Side effect | Recovery |
|---|---|---|---|---|---|
| Follow-up after idle | SW recycled | normal answer with context | — | IndexedDB read | — |
| Interrupted | boot finds inflight | partial answer + "Answer interrupted" + Retry | Retry | marker cleared | resend last question |
| Page unlocked | boot cleanup | overlay disappears from page | — | barrier removed | — |
| Loading | rebuild | normal "thinking" indicator | Stop | — | — |
| Error | IndexedDB read fails | answer proceeds without history + small "context unavailable" note | — | warn log | — |
| Keyboard | — | Retry reachable by Tab, `aria-live` announces interruption | — | — | — |

## 5. Rules
- R1: Cache miss → rebuild from IndexedDB by `conversationId`, text-only, last 40 messages [ASSUMPTION] (D-01, D-06).
- R2: Overlay record written to `storage.session` on start, removed on stop; boot removes orphans (D-03).
- R3: `inflight:<convId>` set at stream start, cleared in `finally` (D-04).
- R4: Keepalive runs while `streams.count() + agentInstances.size > 0` (D-05).
- R5: Nothing with images/base64 goes into `storage.session` (10 MB quota).

## 6. Acceptance Criteria
AC-01: Context survives recycle — Given a 2-turn chat, When the SW is terminated (`chrome://serviceworker-internals` stop / Playwright `worker.close`) and user asks a follow-up, Then the answer uses earlier turns and no `history` field is sent in the payload. [R2 · V3]
AC-02: No stuck page — Given the agent controlling tab T, When the SW is killed, Then after restart T has no overlay/barrier within 2 s. [R3 · V4 · screenshot before/after]
AC-03: No infinite spinner — Given a streaming answer, When the SW dies, Then the panel shows "Answer interrupted" with Retry. [R2 · V3]
AC-04: Keepalive during chat — Given a chat stream longer than 30 s, When it runs, Then the SW is not recycled and keepalive stops after it ends. [R1 · V2]
AC-05: Session storage hygiene — Given any run, When `storage.session` is dumped, Then no value contains `data:image` and total < 1 MB. [R1 · V2]

## 7. Non-functional
- Rebuild ≤50 ms for 40 messages [ASSUMPTION]. `storage.session` use <1 MB.

## 8. Owner Summary
If Chrome pauses ROVAI's background in the middle of things: your chat still remembers what you said, a web page is never left frozen behind the agent's overlay, and an interrupted answer says so with a Retry button instead of spinning forever. Proof: screenshots before/after forcing the background to stop.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01, D-02, D-06 | §5 R1 | AC-01 | R2 | V3 |
| D-03 | §5 R2 | AC-02 | R3 | V4 |
| D-04 | §5 R3 | AC-03 | R2 | V3 |
| D-05 | §5 R4 | AC-04 | R1 | V2 |
| D-01 | §5 R5 | AC-05 | R1 | V2 |
