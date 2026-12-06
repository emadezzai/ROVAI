# 007 ipc-sender-trust — feature design

- Feature ID: 007 · Phase 1 · Status: CONFIRMED · Date: 2026-11-24
- Upstream: 004 (key store, D-04) · Constitution Art. I.2, III.2
- UI impact: NO (no visual change; rejected messages are logged)
- Reverse required: NO

## 1. Current Baseline (verified)
- Router has no sender check: `ROVAI/src/background/ipc-router.ts:47-90`; only logs `sender.id` `:60`.
- `sidecarTabId` overwritten by any tab's message: `ROVAI/src/background/sw.ts:44-48`.
- Payload casts: 37 in `ROVAI/src/background/handlers/agent.ts` (e.g. `apiKey: payload.apiKey as string` `:50,:112,:147`).
- Content scripts on `<all_urls>`: `ROVAI/src/manifest.json:58-70`. Content→SW types include `INLINE_ASK`, `USER_SELECTION_CAPTURED`, `VIDEO_TRANSCRIPT_REQ`, `COURSE_TRANSCRIPT_REQ`, `BROWSER_TASK_PAUSE_RESUME`, `TRANSLATE_PAGE` (exact list fixed in plan from call sites).
- `externally_connectable` `ROVAI/src/manifest.json:53-57`; no `onMessageExternal` anywhere in `src/`.
- `web_accessible_resources` `ROVAI/src/manifest.json:87-92`; only overlay is iframed (`ROVAI/src/background/handlers/overlay.ts:30`).
- Preserve: every legit content flow (inline ask, selection, transcripts, take-control). Risk: missing an allowlist entry silently breaks a feature → plan builds allowlist from grep + e2e.

## 2. Scope
In: sender classification, allowlist, zod for allowlisted payloads, D-04/D-05/D-06/D-07 fixes.
Out: zod for every trusted message (incremental follow-up), port (`ports.ts`) auth beyond same check.

## 3. Target shape
```mermaid
flowchart TD
  M[onMessage msg, sender] --> C{sender class}
  C -- trusted --> R[category route]
  C -- content --> A{type in CONTENT_ALLOWLIST?}
  A -- no --> X[reject ok:false 'forbidden' + warn log]
  A -- yes --> V{zod parse payload}
  V -- fail --> Y[reject ok:false 'invalid payload']
  V -- ok --> R
```
- `shared/ipc/trust.ts`: `classifySender(sender)`, `CONTENT_ALLOWLIST: Record<type, ZodSchema>`.
- Same check applied in `ports.ts` `onConnect`.

## 4. States
| State | Trigger | Output | Side effect |
|---|---|---|---|
| Trusted ok | extension page msg | handled as today | — |
| Content allowed | allowlisted + valid | handled | — |
| Content forbidden | non-allowlisted type | `{ok:false,error:'forbidden'}` | `log.warn` with type + origin (no payload) |
| Invalid payload | schema fail | `{ok:false,error:'invalid payload'}` | warn |

## 5. Rules
- R1: Default-deny for content senders (D-02).
- R2: Allowlisted payloads parsed with zod before handler; handler receives parsed value (D-03).
- R3: No handler reads an API key from a message (D-04).
- R4: `setSidecar` only on trusted `SIDECAR_READY` (D-05).
- R5: Manifest has no `externally_connectable`; WAR minimal (D-06, D-07).

## 6. Acceptance Criteria
AC-01: Forbidden from content — Given a content-script sender, When it sends `SET_SETTINGS` or `START_AGENT`, Then router returns `forbidden` and no handler runs. [R3 · V4 · router unit + adversarial cases]
AC-02: Allowed flows intact — Given a real page, When user uses inline ask, selection capture, YouTube transcript, and Take Control, Then each works as before. [R2 · V3 · Playwright + screenshots]
AC-03: Payload validation — Given an allowlisted type with malformed payload, When sent from content, Then `invalid payload` and no side effect. [R3 · V4]
AC-04: Sidecar tab stable — Given the sidecar open on tab 1, When a content script on tab 2 sends `USER_SELECTION_CAPTURED`, Then `state.sidecarTabId` stays 1. [R2 · V3 · unit + readback]
AC-05: No key injection — Given `START_AGENT` with `payload.apiKey='evil'`, When the agent runs, Then requests use the stored key. [R3 · V4]
AC-06: Manifest surface — Given the built manifest, When inspected, Then no `externally_connectable` and WAR lists no `src/sidecar/*`, and the extension loads with overlay working. [R2 · V3]

## 7. Non-functional
- Router overhead ≤1 ms/message. Logs contain type + origin only, never payload.

## 8. Owner Summary
Websites you visit can no longer ask ROVAI to change your settings or start the agent; only ROVAI's own screens can. Everything you use on pages (inline ask, transcripts, Take Control) keeps working. Proof: tests showing a fake page is refused + screenshots of the real flows still working.

## 9. Traceability
| D | Section | AC | Risk | Level |
|---|---|---|---|---|
| D-01, D-02 | §3 | AC-01, AC-02 | R3/R2 | V4/V3 |
| D-03 | §5 R2 | AC-03 | R3 | V4 |
| D-05 | §5 R4 | AC-04 | R2 | V3 |
| D-04 | §5 R3 | AC-05 | R3 | V4 |
| D-06, D-07 | §5 R5 | AC-06 | R2 | V3 |
