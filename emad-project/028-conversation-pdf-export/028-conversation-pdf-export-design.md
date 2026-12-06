# 028 conversation-pdf-export — Design

Status: CONFIRMED

## Goal
Allow users to export any ROVAI conversation (Sidecar or NTP) to a cleanly formatted, bordered, print-ready PDF with one click.

## Acceptance Criteria
- **AC-01**: Clicking "Export PDF" / "تصدير PDF" in Sidecar (Header icon, `•••` menu, or Command Palette) or NTP opens `src/export/print.html?job=<id>` showing a framed header banner (ROVAI badge, title, date, turn count) and bordered turn cards for every user and assistant message, preserving RTL Arabic, Markdown, code blocks, tables, and Mermaid diagrams.
- **AC-02**: Exported conversations support both `turns`-based structured jobs and legacy `markdown`-only jobs without breaking existing course/tool exports; empty chats disable or guard against exporting blank PDFs.
