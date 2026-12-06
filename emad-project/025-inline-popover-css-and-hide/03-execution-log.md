# 025 inline-popover-css-and-hide — Execution Log

Date: 2026-11-28

## Changes Made

- `ROVAI/src/manifest.json`: Declared `src/inline/popover.css` and `src/overlay/styles/overlay.css` directly in `content_scripts[0].css` alongside `src/content/content.css`.
- `ROVAI/src/content/content.css`: Removed broken relative `@import '../inline/popover.css'` and `@import '../overlay/styles/overlay.css'` directives (which fail in Chrome MV3 content scripts under `@crxjs/vite-plugin`).
- `ROVAI/src/inline/popover.css`: Hardened `#rovai-inline-popover`, `.cc-inline-content`, and button rules against host-page CSS leakage; added `#rovai-inline-popover[hidden]` and `#rovai-inline-popover button[hidden]` rules so hidden/filtered buttons stay hidden.
- `ROVAI/src/inline/popover.ts`: Added defense-in-depth hiding (`hidden = true` + `style.display = 'none'` in `createPopover()` and `hidePopover()`, cleared in `showPopover()`), `btn.hidden` mirroring for filtered action buttons, and viewport-aware clamping/flipping.
- `ROVAI/src/inline/inline.ts`: Added zero-dimension rect guard (`width === 0 && height === 0`) in `onSelectionCaptured` and collapsed-selection `selectionchange` listener to hide the popover immediately when selection clears.
- `ROVAI/tests/unit/manifest.test.ts`: Added assertion that `content_scripts[0].css` lists all three CSS files directly, each exists on disk, and none uses relative `@import`.
- `ROVAI/tests/unit/popover-html.test.ts`: Added jsdom regression tests for `createPopover()`, `showPopover()`, and `hidePopover()` verifying `.hidden`, `hidden`, and `style.display`.
- `ROVAI/tests/integration/inline-hide.test.ts`: Strengthened Playwright E2E test to assert real computed `position: absolute`, `display: flex`, `toBeHidden()` on deselection/outside-click/Escape, hidden state of non-applicable action buttons (`replace`, `youtube_summary`, `find_reviews`), and captured `popover-visible.png` / `popover-hidden.png`.

## Memory Recorded

- `emad-project/memory/gotcha-mv3-content-scripts-css-import-breaks-under-crxjs-vite-plugi.md`
