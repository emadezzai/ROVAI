# 026 inline-popover-actions-broken — Execution Log

Date: 2026-11-28

## Changes Made

- `ROVAI/src/inline/popover.ts`: Added `mousedown` listener (`e.preventDefault(); e.stopPropagation();`) on `#rovai-inline-popover` so clicking popover buttons never collapses `window.getSelection()` before `click` fires.
- `ROVAI/src/inline/ipc.ts`: Updated `sendInlineAsk()` to fire `chrome.runtime.sendMessage({ type: MSG.INLINE_ASK, payload })` synchronously before any `await` (preserving the user gesture for `chrome.sidePanel.open()`), and return `{ ok, opened, forwardedToSidecar }`.
- `ROVAI/src/inline/inline.ts`: Added early return in `onMouseUp` when `e.target` is inside `#rovai-inline-popover` (preventing `showPopover()` from destroying `.cc-inline-skill-btn` nodes like `Explain`, `Summarize`, `Translate` on `mouseup` before `click` fires); added `notifySidecarHint()` using `showPageToast()`.
- `ROVAI/src/background/handlers/inline.ts`: Moved `openSidePanelForTab(sender.tab.id)` before any `await`, persisted `pendingQuickAsk` when `sentCount === 0` so prompts are never lost while the sidecar is closed, and returned `{ ok: true, opened, forwardedToSidecar, payload }`.
- `ROVAI/src/background/handlers/skills.ts`: Called `openSidePanelForTab(tabId)` synchronously before `launchSkill()` awaits `chrome.tabs.get` / `getSkill` so inline skill buttons (`Explain`, `Summarize`, `Translate`) preserve the user gesture and open the side panel immediately.
- `ROVAI/tests/unit/popover-html.test.ts`: Added unit regression test asserting `mousedown` on a popover button calls `preventDefault()`.
- `ROVAI/tests/integration/inline-action.test.ts`: Strengthened Playwright E2E test to assert popover `toBeHidden()`, BOTH `currentSelection` and `pendingQuickAsk` persisted in `chrome.storage.session`, sidecar prompt delivery, and screenshot capture (`action-sidecar.png`).
