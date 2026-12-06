# 009 persist-runtime-state — Owner Proof

Status: READY

## What Changed
- Chat context now survives MV3 service worker termination by rebuilding up to 40 turns directly from IndexedDB (`background/chat/history.ts`) without shipping `history` in `USER_ASK` payloads.
- Page overlays are tracked in `chrome.storage.session` (`overlay:<tabId>`) and automatically cleaned up on SW restart if their owning stream/task is gone, preventing stuck pages.
- Mid-stream SW termination marks `inflight:<convId>` and surfaces an "Answer interrupted" banner with a working **Retry** button instead of spinning forever.
- Keepalive is ref-counted across both chat streams and agent tasks, and `storage.session` stores only compact metadata (no `data:image` URLs).

## Evidence
- E2E SW Lifecycle (`sw-lifecycle.test.ts`): [run.log](verification/01-ac01-context/run.log), [ac01-context.png](verification/01-ac01-context/ac01-context.png), [ac02-unlocked.png](verification/01-ac01-context/ac02-unlocked.png), [ac03-interrupted.png](verification/01-ac01-context/ac03-interrupted.png)
- Unit + Typecheck + Lint + Build (`chat-history`, `recovery`, `keepalive`, `chat-tool-loop`): [run.log](verification/04-ac04-keepalive/run.log)
