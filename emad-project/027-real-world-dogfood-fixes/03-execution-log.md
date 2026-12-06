# 027 real-world-dogfood-fixes — Execution Log

## Root Causes Found & Fixed

1. **Multi-turn memory loss & MV3 Service Worker recycle (`ROVAI/src/background/chat/history.ts`, `ROVAI/src/background/handlers/chat/ask.ts`, `ROVAI/src/sidecar/App.tsx`, `ROVAI/src/sidecar/hooks/useSend.ts`)**
   - `chatHistory.get()` previously cached empty `[]` on miss, permanently shadowing IndexedDB on subsequent reads. Fixed to only cache non-empty history.
   - Added `chatHistory.persistTurn()` so the background SW durably persists completed user+assistant turns to IndexedDB immediately on turn completion (eliminating loss during Sidecar debounce or MV3 SW recycles).
   - Added `chatHistory.sliceRecent(msgs, 20)` so trimming >20 messages never leaves `role: 'assistant'` as `messages[0]` (which Anthropic/MiniMax/OpenAI reject).
   - Fixed `useSend.ts` dispatching `INIT_CONVERSATION` (which wiped `messages: []`) instead of `SET_CONVERSATION_ID` when Turn 1 is sent before `SIDECAR_READY`.
   - Fixed `App.tsx` `handleNewChat` and `Cmd+N` to pass `conversationId` in `MSG.NEW_CHAT` and rotate `conversationId` so SW forgets old history cleanly.
   - Reduced Sidecar IDB persist debounce from 700ms to 150ms.

2. **Explanations hanging or looping (`ROVAI/src/background/agent/loop.ts`, `ROVAI/src/background/tools/browser-read.ts`)**
   - Read-only tools (`browser_read`, `page_snapshot`, `find_elements`, `take_screenshot`) previously set `usedMutatingTool = true`, causing `shouldStop()` to reject plain-text explanations and inject `AGENT_REFLECTION_REQUIRED` loops. Fixed so read-only tools only require explicit completion on explicit action/quiz prompts (`ACTION_PROMPT_RE`), while explanations stop cleanly.
   - Tightened `isRefusalOrIntent` regex so normal Arabic/English explanation openings (`"سأقوم بشرح..."`, `"Let me explain..."`, `"ما ينفعش..."`) are never mistaken for tool-use refusals.
   - Added a bounded `consecutiveReflections` cap (max 2) so the loop never spins to 60 steps.
   - Removed fake `'Example page content for testing browser_read.'` fallback in `browser-read.ts`; now returns `{ ok: false, error }` honestly on read failure.

3. **Long conversation hangs, stalls & MV3 port disconnects (`ROVAI/src/background/agent/loop.ts`, `ROVAI/src/background/agent/history.ts`, `ROVAI/src/shared/llm/stream.ts`, `ROVAI/src/background/agent/executor.ts`, `ROVAI/src/sidecar/hooks/usePort.ts`, `ROVAI/src/ntp/ipc.ts`, `ROVAI/src/ntp/App.tsx`)**
   - `AgentTask.runStep()` now calls `this.history.trim(100_000)` before every LLM call; upgraded `ConversationHistory.trim()` to strip older base64 observation screenshots first (keeping the 2 most recent) while preserving the `user`-first invariant.
   - Preserved `allowedSet` in `AgentTask.updateActiveTabFromToolResult()`.
   - Added pre-task `if (signal.aborted) return;` guard in `ask.ts`.
   - Added 90s idle/stall watchdog (`idleTimeoutMs`) in `stream.ts` so silent stream stalls abort cleanly instead of freezing in `isStreaming: true`.
   - Added 45s per-tool execution timeout in `ToolExecutor.executeTool()` so hung browser tools fail cleanly instead of freezing the loop.
   - Added bounded-backoff auto-reconnect on `port.onDisconnect` in both `usePort.ts` (Sidecar) and `connectNtpStream()` (`ntp/ipc.ts` + `ntp/App.tsx` `ensureConnected()`), fixing permanent hangs on `…` after MV3 SW idle kills.

4. **Env documentation (`ROVAI/.env.example`)**
   - Added `ROVAI_SHOT_DIR=` so `tests/unit/env-example.test.ts` passes.

## Bundle Size Note
- `dist/assets/sw.ts-C82BidpO.js`: 3,945.25 kB (gzip: 1,039.05 kB)
