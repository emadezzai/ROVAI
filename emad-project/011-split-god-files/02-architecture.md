# 011 split-god-files — Architecture & Contracts

Status: CONFIRMED · Inherits: spine AD-07, AD-09, AD-10 · Upstream: 010 (line numbers below are pre-010; re-locate by symbol/message name)

## 1. Target layout
```mermaid
flowchart TB
  R[ipc-router.ts handlers map: chat → handlers/chat/index.ts] --> I
  subgraph ROVAI/src/background/handlers/chat/
    I[index.ts: handle(msg,sender) switch → ≤60 lines]
    I --> A[ask.ts: USER_ASK, NTP_QUERY, CONTEXT_ASK]
    I --> T[transcripts.ts: COURSE_TRANSCRIPT_REQ, STUDY_VIDEO, VIDEO_TRANSCRIPT_REQ]
    I --> F[followups.ts: SUGGEST_FOLLOWUPS]
    I --> H[session.ts: PING, ROVAI_OPEN_SIDECAR, SEED_HISTORY, NEW_CHAT, USER_CANCEL]
    A --> X[context.ts: getActiveTab, getActivePageContent, toImageBlock, system prompt assembly]
  end
  subgraph ROVAI/src/sidecar/
    APP[App.tsx: layout + composition] --> U1[hooks/useStreamEvents.ts: port onPortMessage + runtimeListener stream branch]
    APP --> U2[hooks/useCourseBridge.ts: requestTranscript, getLessonContent, appendDocEntry, cancelCourseRequest]
    APP --> U3[hooks/useVideoStudyBridge.ts: requestVideoTranscript, stopVideo wiring]
    APP --> U4[hooks/useConversationSwitch.ts: switchToTab, handleSelectConversation, handleNewChat, restore]
    APP --> U5[hooks/usePanels.ts: showHistory, showTasks, palette state]
    APP --> U6[hooks/useSend.ts: handleSend]
  end
```

## 2. Caller usage sketch
```ts
// handlers/chat/index.ts
export async function handle(msg: ChatMsg, sender: chrome.runtime.MessageSender) {
  switch (msg.type) {
    case MSG.USER_ASK: return ask.handleUserAsk(msg, sender);
    case MSG.STUDY_VIDEO: return transcripts.handleStudyVideo(msg, sender);
    // ...
    default: return { ok: true, echoedType: msg.type, payload: msg.payload };   // preserve today's fallback (chat.ts tail)
  }
}
// sidecar/App.tsx
const send = useSend({ state, dispatch, hasApiKey });
useStreamEvents({ conversationIdRef, onEvent: handleStreamEvent });
```

## 3. Candidates
| | C1: split by message group / hook concern (winner) | C2: split by layer (validation/service/broadcast files) |
|---|---|---|
| Cohesion | each file = one feature path | one feature spread over 3 files |
| Red flags | none | pass-through layers |
Winner C1. Principle: deep modules organized by behavior.

## 4. Contracts
- Public surface unchanged: `ipc-router.ts` imports `handle` from `./handlers/chat` (folder index) — keep `forgetTabConversation`/other current exports re-exported from `index.ts` if still used (grep).
- Hooks take explicit params; no new React context unless 3+ hooks need the same 4+ values (then `SidecarContext` — avoid if possible).
- ESLint `max-lines`: `['error', { max: 500, skipBlankLines: true, skipComments: true }]` for `src/**`; override listing current offenders >500 (from `wc -l` after 010: e.g. `content/transcript.ts`, `content/linkedin-study.ts`, `sidecar/components/MessageInput.tsx`, `shared/llm/tools.ts`, `background/capture/ax-snapshot.ts`, `background/tools/browser-act.ts`) with `max-lines: off`. That list may only shrink.

## 5. Threat model
Not applicable (pure refactor, R0–R2).

## 6. Budgets
Bundle size change ≤1% (`ROVAI/tests/integration/bundle-size.test.ts`). No runtime change.

## 7. Constitution
- Art. IV.1 — move-only commits.
- Art. II.2 — sidecar screenshots for AC-04.

## 8. YAGNI cuts
Other >500-line files untouched (allowlisted); no state-management library.
