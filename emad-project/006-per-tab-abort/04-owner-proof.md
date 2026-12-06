# 006 per-tab-abort — Owner Proof

Status: READY

## What Changed
- Multiple ROVAI sidecar / NTP chats can now stream at the same time (up to 3 concurrent streams) without one chat canceling or overwriting another.
- Clicking Stop in Chat A aborts only Chat A's request while Chat B finishes normally.
- If two chats try to automate the same browser tab simultaneously, the second receives a clean `tab-busy` response instead of fighting over the page.
- Exceeding 3 concurrent streams returns `too-many-streams` with an inline alert in the sidecar, and closing/canceling a stream immediately frees the slot.

## Evidence
- E2E Playwright (`concurrent-streams.test.ts`): [run.log](verification/01-ac01-parallel/run.log), [ac01-panel-a.png](verification/01-ac01-parallel/ac01-panel-a.png), [ac01-panel-b.png](verification/01-ac01-parallel/ac01-panel-b.png), [ac04-cap.png](verification/01-ac01-parallel/ac04-cap.png)
- Unit + Formal I1–I5 Interleaving Proof (`chat-streams.test.ts`): [run.log](verification/05-ac05-lease/run.log), [broken-variant.log](verification/05-ac05-lease/broken-variant.log)
- Unit + Typecheck + Lint (`sidecar-stream-filter.test.tsx`, `chat-tool-loop.test.ts`): [run.log](verification/03-ac03-tab-busy/run.log)
