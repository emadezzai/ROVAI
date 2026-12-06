# 028 conversation-pdf-export — Owner Proof

Status: READY

## What you asked for
Add a feature to export any ROVAI conversation as a nicely formatted PDF with clean borders and styling.

## What changed
- **One-click Export PDF in Sidecar & NTP**: Added an Export PDF button directly in the Sidecar Header (`[data-testid="btn-export-pdf"]`), inside the `•••` menu, in the Command Palette (`Cmd+K`), and in the New Tab Page (NTP) chat header (automatically disabled when the chat is empty).
- **Bordered editorial PDF layout (`src/export/print.ts` & `print.css`)**: Conversations now render inside a framed A4 page border with a branded ROVAI header card (title, date, message count), individually bordered User and ROVAI turn cards with colored accent stripes, role pills, timestamps, bordered LTR code blocks, isolated inline CLI flags in RTL Arabic, tables, Mermaid diagrams, and quiz cards.
- **Unified with chat tool**: Asking ROVAI in chat to export the conversation as PDF uses the exact same bordered layout.

## See it yourself
- Screen preview screenshot: `verification/01-ac01-pdf-export-e2e/pdf-preview-screen.png`
- Print/PDF layout screenshot: `verification/01-ac01-pdf-export-e2e/pdf-preview-print.png`

## The proof
- Live Chromium E2E + build/typecheck/lint: `verification/01-ac01-pdf-export-e2e/run.log` & `verification/01-ac01-pdf-export-e2e/playwright-report.json`
- Unit tests: `verification/02-ac02-unit/run.log`

## How to check it yourself
1. Reload the unpacked extension from `ROVAI/dist/` in `chrome://extensions`.
2. Open ROVAI Sidecar (or NTP chat), have a conversation, and click the Export PDF icon in the top header (or open `•••` → `تصدير المحادثة PDF` / `Export conversation as PDF`).
3. In the opened print preview tab, pick **Save as PDF** and save.

## Security
- `python3 tools/security_gate.py` passed (`0 critical, 0 high`, `gitleaks: PASS`), logged in `verification/00-security/security.log`. All rendered Markdown/HTML is sanitized with `DOMPurify`.

## Not verified / risks
- Chrome's native OS Save-as-PDF dialog itself is stubbed in headless Playwright (`window.print = () => {}`); the actual rendered `@media print` DOM, borders, and styling were verified visually via `page.emulateMedia({ media: 'print' })`.
