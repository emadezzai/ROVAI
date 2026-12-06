# ROVAI privacy policy

## What leaves your device

- **LLM requests.** Your prompts, page context you ask about, and tool outputs go to the MiniMax API endpoint you configure (default: `https://api.minimax.io/anthropic`) to generate answers.
- **Nothing else.** No analytics and no telemetry are sent unless you configure an endpoint.

## What stays on your device

- API key: `chrome.storage` (never shipped in source)
- Conversations, memories, settings: local IndexedDB
- Page screenshots: captured locally, sent only when you ask the assistant about them

## Permissions

| Permission | Why |
|---|---|
| `debugger` | Agent input dispatch + full-page screenshots (shows infobar only during active capture) |
| `<all_urls>` | Agent reads/acts on the page you point it at |
| `offscreen` | Voice pipeline + pdf.js for PDF text extraction |
| `alarms` + `notifications` | Scheduled tasks + task-complete notices |
| `contextMenus`, `sidePanel`, `tabs`, `history`, `bookmarks`, `sessions`, `tabGroups`, `storage`, `cookies`, `webNavigation`, `clipboardWrite`, `browsingData`, `activeTab` | Feature wiring |

## Third-party services

- MiniMax API. Your prompts and tool outputs go there when you use the assistant, under MiniMax's own privacy policy.

## Data deletion

- Uninstall removes all extension data (IndexedDB, storage).
- Clear individual conversations via the History panel.

Contact: [repository issues page]
