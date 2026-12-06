# 025 inline-popover-css-and-hide — defect design

Status: CONFIRMED
Type: FIX
Date: 2026-11-28

## Bug

- Observed: On real web pages (e.g. `notebook.google.com`), the inline selection toolbar (`Explain`, `Summarize`, `Translate`, `Ask ROVAI`, `Define`, `Rewrite`, `Remember this`, `More…`) renders as raw unstyled browser buttons stuck permanently at the very bottom-left of `document.body` even when no text is selected.
- Expected: The inline selection toolbar must stay completely hidden (`display: none`) unless the user has an active non-empty text selection with a visible bounding rect, and when visible it must render as a styled floating popover positioned near the selection and disappear immediately on deselection, click outside, scroll, or Escape.
- Repro:
  1. Load the built ROVAI extension in Chrome and open any web page (e.g. `notebook.google.com` or test page).
  2. Select any text on the page, then click outside or clear the selection.
  3. Observe the bottom-left of the page: `#rovai-inline-popover` remains visible in normal document flow as unstyled native buttons.
- Where: `ROVAI/src/content/content.css:3-4`, `ROVAI/src/manifest.json:61`, `ROVAI/src/inline/popover.ts:53-58,107-128,189-194`, `ROVAI/src/inline/inline.ts:202-230`
- Memory recall: no match

## Root cause

`@crxjs/vite-plugin` copies CSS files declared in `manifest.json` `content_scripts[].css` verbatim into `dist/` without resolving CSS `@import`. `ROVAI/src/content/content.css` used relative `@import '../inline/popover.css';` and `@import '../overlay/styles/overlay.css';`. In Chrome MV3 content scripts, relative `@import` resolves against the host page origin (404 / CSP blocked), and `dist/src/overlay/styles/overlay.css` is not even emitted. Consequently, `popover.css` never loaded on host pages: `#rovai-inline-popover` lacked `position: absolute`, all visual styling, and `#rovai-inline-popover.hidden { display: none !important; }`. Because `hidePopover()` only toggled the `.hidden` class, once created the popover remained permanently visible in document flow at the bottom-left of `document.body`. Additionally, `onMouseUp` did not guard against zero-sized selection rects (`rect.width === 0 && rect.height === 0`), and `inline-hide.test.ts` only asserted `toHaveClass(/hidden/)` instead of `toBeHidden()`.

## Acceptance Criteria

AC-01: Regression — Given a host page with ROVAI loaded, when the user selects text with a visible bounding rect, `#rovai-inline-popover` renders styled (`position: absolute`, non-native button styling) near the selection; when the user deselects, clicks outside, presses Escape, or has a zero-sized selection rect, `#rovai-inline-popover` is actually hidden (`display: none` / `toBeHidden()`) and never appears at the bottom-left of the page (R2).
AC-02: Content-script CSS integrity — `manifest.json` declares `src/inline/popover.css` and `src/overlay/styles/overlay.css` directly (no broken relative `@import` in `src/content/content.css`), and all declared content-script CSS files exist in `dist/` (R2).
