# Owner Proof — 025 Inline Popover CSS & Hide Fix

Status: READY

## What you asked for
Fix the ROVAI inline selection toolbar (`Explain`, `Summarize`, `Translate`, `Ask ROVAI`, `Define`, `Rewrite`, `Remember this`, `More…`) that was appearing as unstyled native buttons permanently stuck at the bottom-left of real websites (like `notebook.google.com`) even when no text was selected.

## What changed
- Removed broken relative `@import` lines from `ROVAI/src/content/content.css` and declared `src/inline/popover.css` and `src/overlay/styles/overlay.css` directly in `ROVAI/src/manifest.json` under `content_scripts[0].css` so Chrome MV3 actually injects them on every web page.
- Hardened `ROVAI/src/inline/popover.css` against host-page styles and added `[hidden]` rules so non-applicable actions (`Replace in place`, `Summarize video`, `Reviews & deals`) stay hidden unless their rule matches.
- Updated `ROVAI/src/inline/popover.ts` so creating and hiding the popover always enforces `.hidden`, `hidden = true`, and `style.display = 'none'` (defense-in-depth even if a host page overrides `.hidden`), and clamps/flips position inside the viewport.
- Updated `ROVAI/src/inline/inline.ts` to ignore zero-sized selection rects and immediately hide the popover on collapsed `selectionchange`.

## See it yourself
- While text is selected: ![Popover visible](verification/01-ac01-regression/popover-visible.png)
- After deselecting: ![Popover hidden](verification/01-ac01-regression/popover-hidden.png)

## The proof
- AC-01 (Playwright E2E + computed CSS + screenshots): `verification/01-ac01-regression/run.log`, `verification/01-ac01-regression/playwright.json`, `verification/01-ac01-regression/popover-visible.png`, `verification/01-ac01-regression/popover-hidden.png`.
- AC-02 (Typecheck, lint, unit tests, and built `dist/` CSS presence): `verification/02-ac02-css-integrity/run.log`.

## How to check it yourself
1. Open `chrome://extensions` and click **Reload** on ROVAI (loaded from `ROVAI/dist/`).
2. Refresh `notebook.google.com` (or any website).
3. Confirm nothing appears at the bottom-left of the page.
4. Highlight any text — confirm the styled white floating toolbar appears cleanly above your selection.
5. Click anywhere outside or press `Escape` — confirm it disappears immediately.

## Security
- `python3 tools/security_gate.py` passed with 0 critical, 0 high, and `gitleaks` PASS (`verification/00-security/security.log`).

## Not verified / risks
- Pre-existing `ROVAI/tests/integration/inline-show.test.ts` still asserts the legacy count of 4 buttons from Phase 07 (before Feature 017 added inline skills/actions); left untouched as out of scope for this defect fix.
- No changes pushed to GitHub; awaiting owner reload check and explicit push approval if desired.
