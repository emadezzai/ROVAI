# 028 conversation-pdf-export — Task Cards

1. Extend `PrintJob` + add `open-pdf.ts` helper.
2. Upgrade `print.ts` + `print.css` with framed A4 border, header banner, and bordered User/ROVAI turn cards.
3. Wire Export PDF into Sidecar (`Header.tsx`, `App.tsx`) and NTP (`ntp/App.tsx`).
4. Add unit tests (`conversation-pdf-export.test.ts`) and Playwright E2E with screenshots (`tests/integration/conversation-pdf-export.test.ts`).
5. Run full CI checks, visual inspection, security gate, and `emad.py finish`.
