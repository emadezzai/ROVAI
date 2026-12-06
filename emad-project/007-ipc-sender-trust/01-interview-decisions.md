# 007 ipc-sender-trust — interview decisions

Status: CONFIRMED (owner proceeded to planning 2026-11-24; [ASSUMPTION] rows accepted)

## Goal (restated)
1. User goal: a web page can never make ROVAI change settings or start an agent.
2. Core problem: router routes by type prefix only (`ipc-router.ts:47-90`); content scripts on `<all_urls>` get the same power as extension pages; payloads are cast, not validated.
3. Scope: Small/Large — one router gate + schemas for the untrusted surface.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Large (one folder) | — | CONFIRMED (assumption accepted) | all | — |
| D-01 | How is trust decided? | — | `trusted` = `sender.id === chrome.runtime.id` AND `sender.url` starts with `chrome-extension://<id>/`; everything else = content | Uses Chrome-provided sender fields only | CONFIRMED (assumption accepted) | §3 | AC-01 |
| D-02 | What may content scripts send? | — | Explicit allowlist derived from content-side `sendMessage` call sites; all else rejected | Default-deny | CONFIRMED (assumption accepted) | §3 | AC-01, AC-02 |
| D-03 | Payload validation | — | zod schema per allowlisted type, at the router (Constitution Art. I.2) | Trusted types typed incrementally later | CONFIRMED (assumption accepted) | §5 | AC-03 |
| D-04 | `START_AGENT` `payload.apiKey` | — | Ignored; key only from 004 store | Removes key injection | CONFIRMED (assumption accepted) | §5 | AC-05 |
| D-05 | `sidecarTabId` set from any tab message (`sw.ts:47`) | — | Set only from `SIDECAR_READY` by trusted sender | Bug fix | CONFIRMED (assumption accepted) | §5 | AC-04 |
| D-06 | `externally_connectable: localhost:*` | — | Remove (no `onMessageExternal` listener exists) | Shrinks attack surface; zero users | CONFIRMED (assumption accepted) | §5 | AC-06 |
| D-07 | `web_accessible_resources` exposes `src/sidecar/*` to all sites | — | Keep only `overlay/*` (iframed by `handlers/overlay.ts:30`) and assets proven needed in plan | Stops sites framing the chat UI | CONFIRMED (assumption accepted) | §5 | AC-06 |

## Glossary
- **Trusted sender**: extension page (sidecar, NTP, options, onboarding, overlay iframe).
- **Content sender**: any content script running inside a web page.

## ADR-007-1 — Default-deny for content senders
Decision: router checks sender class before category dispatch. Consequence: new content→SW messages must be added to the allowlist with a schema.
