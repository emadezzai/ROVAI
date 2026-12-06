# ROVAI (Chrome MV3 Extension)

An AI-powered browsing assistant built as a Chrome Manifest V3 extension, powered by MiniMax-M3 over the Anthropic-compatible API.

## Stack

- **Extension**: Chrome MV3, Manifest V3
- **Build**: Vite + [`@crxjs/vite-plugin`](https://crxjs.dev/vite-plugin)
- **UI**: React 18
- **LLM**: [`@anthropic-ai/sdk`](https://www.npmjs.com/package/@anthropic-ai/sdk), pointed at `https://api.minimax.io/anthropic`
- **Tests**: Vitest (file/unit), Playwright (integration), Node script (LLM-graded)

## Setup

```bash
cd ROVAI
npm install
npm run dev        # vite watch mode
npm run build      # production build → dist/
npm test           # vitest file + unit tests
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
```

Load the extension:

1. `npm run build` produces `dist/`
2. Open `chrome://extensions/`
3. Enable **Developer mode**
4. Click **Load unpacked** → select `ROVAI/dist/`

## Configuration

The extension reads the MiniMax API key from `chrome.storage.session` (set via the sidecar settings panel). No key is shipped in source.

## Project layout

```
ROVAI/
├── src/
│   ├── background/    # service worker (IPC router)
│   ├── content/       # content scripts (selection, input barrier)
│   ├── sidecar/       # React side panel
│   ├── overlay/       # floating overlay
│   ├── inline/        # selection popover
│   ├── ntp/           # new tab page override
│   ├── voice/         # voice UI
│   ├── shared/        # ipc, llm, tools, storage, capture, ui
│   └── manifest.json
├── tests/             # unit, integration, llm
├── scripts/           # dev.mjs, build.mjs
├── icons/             # 16/48/128 px + svg
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
└── playwright.config.ts
```

## Permissions

- `debugger`: used by the agent's CDP input dispatch (`browser_act`, trusted clicks/typing) and full-page screenshots. Chrome shows a "debugging this browser" infobar **only while** a debugger session is attached; it detaches immediately after the action. If you don't use the browser-agent tools, this permission is never exercised.
- `<all_urls>` host access: needed for the agent's read-page and page-action tools on arbitrary sites.
- `offscreen`: voice pipeline and PDF text extraction (pdf.js can't run in a service worker).
- `alarms` / `notifications`: scheduled tasks and task-complete notices.
- `downloads`: agent-initiated file downloads (gated by Settings → Agent).
- `contextMenus`, `sidePanel`, `tabs`, `history`, `bookmarks`, `sessions`, `tabGroups`, `storage`, `cookies`, `webNavigation`, `clipboardWrite`, `browsingData`, `activeTab`: feature wiring.

Your MiniMax API key lives in `chrome.storage` on your machine and is only sent to `api.minimax.io` (or the base URL you configure). Nothing is sent anywhere else.

## License

MIT, see `LICENSE`.
