# 028 conversation-pdf-export — Interview Decisions

- D-01: Reuse the existing MV3 print-page pipeline (`src/export/print.html` + `chrome.storage.session` `PrintJob`) so Arabic RTL shaping (`Cairo` font), code blocks, tables, Mermaid diagrams, and quiz cards render natively in Chromium with zero new npm dependencies.
- D-02: Add structured `kind: 'conversation'` + `turns` support to `PrintJob` so exported conversations render with a framed A4 page border, branded header card (title, date, message count, source URL), and individually bordered User / ROVAI turn cards with role badges and timestamps.
- D-03: Expose one-click "Export PDF" / "تصدير PDF" in Sidecar Header (quick icon button + `•••` menu), Sidecar Command Palette (`Cmd+K`), and NTP chat view (when messages exist).
