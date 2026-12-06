# AC-04 / AC-06 interrogation — adapter, stream, migration, cancel

Reviewer: independent general-purpose agent (not the author), static review only, attack brief: lossy Anthropic→AI SDK conversion, stream result mapping, migration data loss and boot ordering, cancel/release races.

Findings fixed at head, each with a test:
- C1 cancelled turn could release a newer stream's keepalive/inflight/leases (streams.ts, ask.ts) → `isCurrent` guard; `tests/unit/chat-streams.test.ts` "cancel frees the slot at once, and the cancelled turn cannot release a newer stream…"
- A1 invalid tool calls put a raw string into history (stream.ts) → object input kept; `tests/unit/llm-adapter.test.ts` "keeps an object input when the model sends an invalid tool call"
- A2 reasoning blocks merged / redacted thinking dropped (stream.ts) → each reasoning block kept with its own signature
- A3 orphan tool_use / tool_result made the SDK refuse the whole prompt (adapter.ts) → `repairToolPairing`; `tests/unit/llm-adapter.test.ts` "tool pairing repair"
- B1 migration marked itself done on partial failure; B2 custom legacy model overwritten; B3 failed migration let resume delete checkpoints (migrate.ts, sw.ts) → done flag only after the Chat slot exists, legacy model kept, resume skipped when migrations failed

Not changed (low): image content in an `is_error` tool result is dropped (text kept); empty assistant turns produce no message.

Regression lane (baseline vs head): the 17 e2e files that failed in the full Playwright run were re-run on the pre-013 commit in a separate worktree: 14 fail there too (stale tests or environment: options-open, storage-full, sidecar-opens, llm-chat with an invalid MINIMAX_API_KEY, …). The 3 that were ours (bundle-size from 30 MB of source maps, live-LLM tests without the resolver, one transient tab-load) were fixed; tab-load passes at head.
