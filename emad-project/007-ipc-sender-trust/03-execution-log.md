# 007 ipc-sender-trust — Execution Log

## Requirement Traceability Matrix

| AC | User Action | UI / State | API / IPC | Validation / Auth | Service / Domain | DB / Storage | Result / Feedback | Test Seam | Principles Applied | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| AC-01 | Content script sends `SETTINGS_API_KEY_SET` / `START_AGENT` | — | `sw.ts` onMessage + `ports.ts` onConnect | `gateMessage()` default-deny | `shared/ipc/trust.ts` | Storage unchanged | Returns `{ok:false,code:'forbidden'}`, warns type+origin | `ipc-trust.test.ts` | boundary-discipline, prove-it-works | DONE |
| AC-02 | User uses inline ask, selection, study buttons | `transcript.ts`, `linkedin-study.ts`, `sidecar/App.tsx` | `CONTENT_ALLOWLIST` + `isTrusted` + `sender.tab` check | `e.isTrusted` + zod schema | `handlers/*` | — | Legit flows work; synthetic `.click()` ignored | `ipc-trust.test.ts`, `inline-action.test.ts`, `selection.test.ts` | boundary-discipline, fix-root-causes | DONE |
| AC-03 | Content sends malformed allowlisted payload | — | `gateMessage()` | `CONTENT_ALLOWLIST[type].safeParse` | `shared/ipc/trust.ts` | — | Returns `{ok:false,code:'invalid-payload'}` | `ipc-trust.test.ts` | boundary-discipline | DONE |
| AC-04 | Content sends msg from tab 2 while sidecar on tab 1 | — | `sw.ts` `SIDECAR_READY`/`SIDECAR_OPEN` | `gate.senderClass === 'extension'` | `state.ts` `setSidecar` | `state.sidecarTabId === 1` | Sidecar tab ID stable | `sw-sender.test.ts` | separate-before-serializing-shared-state | DONE |
| AC-05 | `START_AGENT` payload includes `apiKey: 'evil'` | — | `handlers/agent.ts` | Ignores `payload.apiKey` | `getLLMConfig()` | `chrome.storage.local` | AgentTask uses stored key | `agent-handler-key.test.ts` | foundational-thinking | DONE |
| AC-06 | Build MV3 manifest | — | `manifest.json` | No `externally_connectable`; WAR `overlay/*`, `inline/*` | — | — | Extension loads & overlay works | `manifest.test.ts`, `overlay-show.test.ts` | subtract-before-you-add | DONE |

## Task Card Execution State

- [x] T-01 `trust.ts` pure gate (`DONE`)
- [x] T-02 Wire gate into SW + ports + sidecar-tab fix (`DONE`)
- [x] T-03 Remove payload apiKey (`DONE`)
- [x] T-04 Gesture + sidecar guards (`DONE`)
- [x] T-05 Manifest surface (`DONE`)
- [x] T-06 Quality gate & pre-push (`DONE`)

## Ponytail Anti-Bloat Log

- Single pure `gateMessage()` choke point in `ROVAI/src/shared/ipc/trust.ts` instead of 12 per-handler checks.
- Removed `externally_connectable` and unused `src/sidecar/*`, `src/voice/*` from `web_accessible_resources`.
- Shortcut markers: none (`ponytail:` count = 0).
