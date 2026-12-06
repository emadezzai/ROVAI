# 028 conversation-pdf-export — Execution Log

## Changes Implemented
- `ROVAI/src/shared/export/print-job.ts`: Extended `PrintJob` with `kind?: 'document' | 'conversation'`, `turns?: PrintTurn[]`, and `exportedAt?: number`.
- `ROVAI/src/shared/export/open-pdf.ts`: Added `exportConversationToPdf()` to filter visible turns, stage the `PrintJob` in `chrome.storage.session`, and open `src/export/print.html?job=<id>`.
- `ROVAI/src/export/print.ts` & `ROVAI/src/export/print.css`: Implemented structured conversation PDF rendering with A4 page frame border, branded `.conv-header` banner, bordered `.turn-card--user` & `.turn-card--assistant` cards with role badges & timestamps, bordered LTR code blocks, `direction: ltr; unicode-bidi: isolate;` for inline code flags inside RTL Arabic, and clean `@media print` pagination.
- `ROVAI/src/background/tools/export-conversation.ts`: Updated `export_conversation` tool (`format: 'pdf'`) to emit structured `kind: 'conversation'` jobs when exporting the full conversation.
- `ROVAI/src/sidecar/components/Header.tsx`, `ROVAI/src/sidecar/App.tsx`, `ROVAI/src/ntp/App.tsx`: Wired one-click "Export PDF" / "تصدير PDF" in Sidecar Header icon button, `•••` menu, Command Palette (`Cmd+K`), and NTP chat view.
- `ROVAI/tests/unit/conversation-pdf-export.test.ts` & `ROVAI/tests/integration/conversation-pdf-export.test.ts`: Added unit and live Chromium E2E tests with screen & print-emulated screenshots.
