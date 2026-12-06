# Owner Proof — 026 Inline Popover Actions Fix

Status: READY

## What you asked for
Fix the ROVAI inline selection popover actions (`Explain`, `Summarize`, `Translate`, `Ask ROVAI`, `Define`, `Rewrite`, `Remember this`, `More…`) where clicking any button closed the toolbar and did nothing in the extension.

## What changed
- Prevented `mousedown` on `#rovai-inline-popover` from collapsing the page's text selection before `click` fires (`ROVAI/src/inline/popover.ts`), and ignored `mouseup` events originating inside `#rovai-inline-popover` in `ROVAI/src/inline/inline.ts` so dynamic skill buttons (`Explain`, `Summarize`, `Translate`) are never destroyed and recreated mid-click before `click` fires.
- Preserved Chrome's user gesture all the way to `chrome.sidePanel.open()` by removing `await` calls before `chrome.runtime.sendMessage` in `ROVAI/src/inline/ipc.ts` and calling `openSidePanelForTab()` synchronously before any `await` in `ROVAI/src/background/handlers/inline.ts` and `ROVAI/src/background/handlers/skills.ts` (`Explain`, `Summarize`, `Translate`).
- Persisted `pendingQuickAsk` in `chrome.storage.session` inside `ROVAI/src/background/handlers/inline.ts` whenever the sidecar is not already open, so `Ask ROVAI`, `Define`, and `Rewrite` prompts are never dropped.
- Added on-page toast feedback (`showPageToast`) in `ROVAI/src/inline/inline.ts` for `Remember this`, `Replace in place`, disconnected content scripts, and fallback guidance if Chrome blocks auto-opening the side panel.

## See it yourself
- Sidecar receiving and running the clicked inline popover action: ![Sidecar receiving inline action](verification/01-ac01-inline-action/action-sidecar.png)

## The proof
- AC-01 (Playwright E2E `inline-action.test.ts` + `inline-hide.test.ts` + JSON report + screenshot): `verification/01-ac01-inline-action/run.log`, `verification/01-ac01-inline-action/playwright.json`, `verification/01-ac01-inline-action/action-sidecar.png`.
- AC-02 (Typecheck, lint, `popover-html.test.ts`, `skills-launch.test.ts`): `verification/02-ac02-unit-guards/run.log`.

## How to check it yourself
1. Open `chrome://extensions` and click **Reload** on ROVAI (built in `ROVAI/dist/`).
2. Refresh `notebook.google.com` (or any website).
3. Highlight any text and click **Summarize**, **Explain**, **Translate**, **Ask ROVAI**, or **Remember this**.
4. Confirm the side panel opens and runs the action (or shows a toast if Chrome requires a toolbar click), and **Remember this** shows a `"Saved to ROVAI memory."` toast.

## Security
- `python3 tools/security_gate.py` passed with 0 critical, 0 high, and `gitleaks` PASS (`verification/00-security/security.log`).

## Not verified / risks
- No changes pushed to GitHub; awaiting owner reload verification and explicit push approval (`"Okay, push"`).
