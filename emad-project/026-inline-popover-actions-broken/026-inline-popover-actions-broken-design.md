# 026 inline-popover-actions-broken — defect design

Status: CONFIRMED
Type: FIX
Date: 2026-11-28

## Bug

- Observed: Clicking any action button (`Explain`, `Summarize`, `Translate`, `Ask ROVAI`, `Define`, `Rewrite`, `Remember this`, `More…`) in the ROVAI inline selection popover appears to do nothing on real web pages (e.g. `notebook.google.com`).
- Expected: Clicking a popover button must preserve the active selection across `mousedown` so `click` reliably fires; `INLINE_ASK` and `SKILL_LAUNCH` must queue `pendingQuickAsk` whenever the sidecar is not already open, attempt to open the side panel, and display a clear on-page toast (`showPageToast`) when Chrome MV3 blocks auto-opening `sidePanel` without a toolbar gesture (or confirm `"Saved to ROVAI memory"` for `Remember this`).
- Repro:
  1. Open `notebook.google.com` with ROVAI loaded and the side panel closed.
  2. Highlight any text to open `#rovai-inline-popover`.
  3. Click `Summarize` or `Ask ROVAI`.
  4. Observe: popover closes and nothing happens — no side panel opens, no prompt is queued for `INLINE_ASK`, and no toast feedback is shown.
- Where: `ROVAI/src/inline/popover.ts:53-58`, `ROVAI/src/inline/inline.ts:21-116`, `ROVAI/src/inline/ipc.ts:39-57`, `ROVAI/src/background/handlers/inline.ts:28-71`, `ROVAI/src/background/skills/launch.ts:99-145`
- Memory recall: no match

## Root cause

1. Clicking a `<button>` inside `#rovai-inline-popover` fired `mousedown` without `e.preventDefault()`, collapsing `window.getSelection()` on real pages and triggering `onSelectionChange` (`activeSelection = null; hidePopover()`) before `click` could fire.
2. In `ROVAI/src/background/handlers/inline.ts`, `MSG.INLINE_ASK` never persisted `pendingQuickAsk` when no sidecar port was connected (`sentCount === 0`), so prompts from `Ask ROVAI`, `Define`, `Rewrite`, etc. were dropped whenever the side panel was closed.
3. In Chrome MV3, `chrome.sidePanel.open()` from a content-script `runtime.sendMessage` fails when no toolbar/command user gesture is present. Neither `background/handlers/inline.ts` nor `background/skills/launch.ts` reported `{ opened, forwardedToSidecar }` back to the content script, and `inline.ts` displayed no `showPageToast` feedback (including for `Remember this`), making every button look dead.

## Acceptance Criteria

AC-01: Regression — Given a host page with ROVAI loaded and the sidecar closed, when the user selects text and clicks an inline popover button (`Summarize` or `Ask ROVAI`), `mousedown` on the popover prevents selection collapse, the action reaches the service worker, `pendingQuickAsk` is stored in `chrome.storage.session`, a visible `#cc-page-toast` feedback message is shown when the sidecar cannot auto-open, and opening the sidecar executes the queued prompt (R2).
AC-02: Remember & error feedback — Clicking `Remember this` persists the memory and displays a confirmation `#cc-page-toast`, and `mousedown` on `#rovai-inline-popover` calls `preventDefault()` in unit tests (R1).
