# 028 conversation-pdf-export — Architecture & Contracts

- `ROVAI/src/shared/export/print-job.ts`: Extend `PrintJob` with optional `kind?: 'document' | 'conversation'`, `exportedAt?: number`, and `turns?: TranscriptTurn[]`.
- `ROVAI/src/shared/export/open-pdf.ts`: Leaf helper `exportConversationToPdf(opts)` that filters visible turns, stages the `PrintJob` in `chrome.storage.session`, and opens `chrome.runtime.getURL('src/export/print.html?job=<id>')` in a new tab.
- `ROVAI/src/export/print.ts` & `ROVAI/src/export/print.css`: Render `kind === 'conversation'` with a framed A4 border, branded document header card, and bordered `.turn-card--user` / `.turn-card--assistant` cards with role pills, timestamps, bordered code blocks, and clean `@media print` pagination.
- `ROVAI/src/sidecar/components/Header.tsx`, `ROVAI/src/sidecar/App.tsx`, `ROVAI/src/ntp/App.tsx`: Wire Export PDF button/menu/palette actions cleanly.
