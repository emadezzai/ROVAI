# 006 per-tab-abort — feature design (concurrent, independently cancellable streams)

- Feature ID: 006 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Downstream: 009 (history keyed by conversation), 010 (loop unification reuses stream registry)
- UI impact: YES (sidecar/NTP only render their own stream; new "too many running" message)
- Reverse required: NO

## 1. Current Baseline (verified)
- Global controller `ROVAI/src/background/handlers/chat.ts:70`; aborted on every new ask `:593-598` and on `USER_CANCEL` `:401-407`.
- History keyed by tab `ROVAI/src/background/handlers/chat.ts:75-85`; tab chosen from payload `:575-581,624-628`.
- Sidecar: thread bound to panel not tab `ROVAI/src/sidecar/App.tsx:104-123`; filter disabled `ROVAI/src/sidecar/App.tsx:126`; cancel without id `ROVAI/src/sidecar/App.tsx:718-719,1042`.
- 4 of 14 `broadcast('sidecar', …)` in chat.ts carry no `tabId` (e.g. `:609,:613`).
- Overlay/debugger cleanup per ask in `finally` `ROVAI/src/background/handlers/chat.ts:1235-1250`.
- Preserve: overlay "Take Control" pause, cleanup on finish. Risk: two sidecar windows + NTP all listening to the same broadcast.

## 2. Scope
In: stream registry, conversation-scoped events/cancel, UI filtering, tab lease, concurrency cap.
Out: per-stream budgets, queueing UI.

## 3. Target shape
```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Streaming: USER_ASK(convId) [running<3]
  Idle --> Rejected: USER_ASK [running>=3]
  Streaming --> Streaming: USER_ASK(same convId) / abort old, start new
  Streaming --> Cancelled: USER_CANCEL(convId)
  Streaming --> Done: final answer
  Streaming --> Failed: error
  Cancelled --> Idle: release leases
  Done --> Idle: release leases
  Failed --> Idle: release leases
```
- `background/chat/streams.ts`: `start(convId) → AbortSignal`, `cancel(convId)`, `finish(convId)`, `count()`, `lease(tabId, convId) → boolean`, `release(convId)`.
- Every chat broadcast carries `conversationId`. UI accepts an event iff `msg.conversationId === state.conversationId`.

## 4. UI states
| State | Trigger | Visible UI | Actions | Side effect | Recovery |
|---|---|---|---|---|---|
| Idle | — | input enabled | send | — | — |
| Streaming | own stream | tokens + Stop | stop, switch chat | — | — |
| Other chat streaming | another conv running | nothing from it leaks in | send normally | — | — |
| Cap reached | 4th ask | inline error "3 chats are already running — stop one first" | stop others from History | none | retry |
| Cancelled | Stop | partial answer kept + "Stopped" | resend | — | — |
| Tab busy | lease denied | tool step shows "Tab is controlled by another chat" | wait/stop other | — | — |
| Network fail | error event | existing error block | retry | — | — |
| Keyboard | Esc | Esc stops own stream; focus returns to input | — | — | — |

## 5. Rules
- R1: Abort affects only the matching `conversationId` (D-01, D-06).
- R2: Same-conversation re-ask aborts previous before starting (D-03).
- R3: `count() >= 3` → reject before any LLM call (D-04).
- R4: A tab has ≤1 lease; overlay/debugger cleanup only for leases owned by the finishing stream (D-05).
- R5: Every event without `conversationId` is a bug — unit test enumerates broadcast calls.

## 6. Acceptance Criteria
AC-01: Parallel streams isolated — Given conversations A and B, When both ask at once, Then both complete and no token from A appears in B's view. [R3 · V4 · Playwright two panels + interleaving unit test]
AC-02: Cancel isolation — Given A and B streaming, When A is stopped, Then B completes normally and A shows "Stopped". [R3 · V4]
AC-03: Re-ask in same chat — Given A streaming, When user sends a new message in A, Then old stream aborts and only the new answer renders. [R2 · V3]
AC-04: Concurrency cap — Given 3 running streams, When a 4th ask arrives, Then the UI shows the cap message and no LLM request is made. [R2 · V3]
AC-05: Tab lease — Given A controls tab T, When B's tool targets T, Then B gets "tab busy" and A's overlay stays until A finishes. [R4 · V5 · model-checked lease/abort statechart]
AC-06: Cleanup ownership — Given A and B on different tabs, When A finishes, Then only A's overlay and debugger are removed. [R3 · V4]

## 7. Non-functional
- Max 3 concurrent streams (D-04). Memory: ≤3 controllers. No added latency.

## 8. Owner Summary
You can ask in two chats at once and both answers finish. Pressing Stop stops only that chat. A third-plus chat waits with a clear message instead of silently killing others. Two chats can't fight over the same tab. Proof: video/screenshots of two panels streaming side by side and stopping one.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01, D-02 | §3 | AC-01 | R3 | V4 |
| D-01, D-06 | §5 R1 | AC-02 | R3 | V4 |
| D-03 | §5 R2 | AC-03 | R2 | V3 |
| D-04 | §5 R3 | AC-04 | R2 | V3 |
| D-05 | §5 R4 | AC-05 | R4 | V5 |
| D-05 | §5 R4 | AC-06 | R3 | V4 |
