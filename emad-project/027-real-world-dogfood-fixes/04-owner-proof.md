# 027 real-world-dogfood-fixes — Owner Proof

Status: READY

## What you asked for
Act like a real human user across 30 diverse tasks (explaining web pages, interacting with/controlling web pages, long multi-turn conversations, handling restarts/stalls) to find and fix why ROVAI hangs, ignores explanations, fails to act on pages, and loses conversation memory between turns.

## What changed
- **Durable multi-turn memory (`chat/history.ts`, `handlers/chat/ask.ts`, `sidecar/App.tsx`, `sidecar/hooks/useSend.ts`)**: SW now persists completed turns directly to IndexedDB, never caches empty history on miss, enforces a `user`-first message invariant when trimming long (>20-message) chats, fixes Turn 1 message wiping before `SIDECAR_READY`, and clears SW history cleanly on `New Chat` / `Ctrl+N`.
- **Clean page explanations without reflection loops (`agent/loop.ts`, `tools/browser-read.ts`)**: Read-only tools (`browser_read`, `page_snapshot`, `find_elements`, `take_screenshot`) no longer trigger mutating-task reflection on explanation prompts; tightened refusal detection so normal Arabic/English explanations (`"سأقوم بشرح..."`, `"Let me explain..."`) stop cleanly; capped reflection nudges to 2 max; removed fake `example.com` fallback in `browser_read`.
- **No more hangs or silent stalls (`agent/loop.ts`, `agent/history.ts`, `shared/llm/stream.ts`, `agent/executor.ts`, `sidecar/hooks/usePort.ts`, `ntp/ipc.ts`, `ntp/App.tsx`)**: Added automatic history trimming + screenshot compaction on long agent runs, 90s stream stall watchdog, 45s per-tool timeout, and automatic port reconnection after Chrome MV3 Service Worker recycles in both Sidecar and NTP.

## See it yourself
- Sidecar screenshot: `verification/01-ac01-dogfood-30-tasks/sidecar-verified.png`
- NTP multi-turn + post-SW-restart screenshot: `verification/01-ac01-dogfood-30-tasks/ntp-verified.png`

## The proof
- Full static + unit + 30-task live Chromium E2E run: `verification/01-ac01-dogfood-30-tasks/run.log`
- Playwright JSON report: `verification/01-ac01-dogfood-30-tasks/playwright-report.json`
- Permanent regression tests: `ROVAI/tests/unit/dogfood-fixes.test.ts` and `ROVAI/tests/integration/dogfood-30-tasks.test.ts`

## How to check it yourself
1. Reload the unpacked extension from `ROVAI/dist/` in `chrome://extensions`.
2. Open any website, ask ROVAI to explain it, follow up across several turns, ask it to click/fill/select on the page, and test New Chat / NTP chat.
3. Re-run the automated 30-task live suite: `cd ROVAI && npx playwright test tests/integration/dogfood-30-tasks.test.ts`.

## Security
- `python3 tools/security_gate.py` passed (`0 critical, 0 high`, `gitleaks: PASS`), logged in `verification/00-security/security.log`.

## Not verified / risks
- Live external LLM provider API calls (real MiniMax/OpenAI/Anthropic billing keys) were not invoked because no `.env` API key is present in this workspace; all 30 live browser tasks were verified end-to-end against the real MV3 extension in Chromium using the deterministic local Anthropic-wire SSE `FakeLLMServer`.
