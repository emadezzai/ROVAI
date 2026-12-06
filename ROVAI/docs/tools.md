# Agent Tools

The ROVAI agent can call any tool in `src/shared/llm/tools.ts` during its
loop. Tools registered against `src/background/tools/registry.ts` are wired in via
the top-level imports in `src/background/tools/index.ts`.

A tool is only callable when **both** are true: (1) a handler is `register()`-ed and
imported in `tools/index.ts`, and (2) a schema with the same `name` is in
`BROWSER_TOOLS`. `tests/unit/tools-surface.test.ts` enforces this parity.

## Tool surface

| tool | purpose |
|---|---|
| `browser_act` | one trusted page interaction (click/type/scroll/select/drag/press/wait) |
| `browser_read` / `get_page_html` | structured page read / raw outer HTML |
| `browser_get_url_content` | fetch + extract any URL |
| `search_web` | public web search (DuckDuckGo HTML, no key) |
| `browser_navigate` / `open_page` | navigate a tab / open a URL |
| `manage_tab` | list / switch / back / forward / reload / pin / unpin / duplicate / mute |
| `close_browser_tabs` / `group_open_browser_tabs` / `ungroup_open_browser_tabs` / `list_tab_groups` | tab + group management |
| `search_browser` / `search_history` / `search_bookmarks` / `list_bookmarks` / `search_tabs` | browser-data search |
| `find_elements` | locate elements by text / role / selector, producing targets for `browser_act` |
| `get_selection` | the user's current highlighted text |
| `take_screenshot` | visible tab, full page, or a `rect` region |
| `create_file` / `download` | save generated content / download a URL |
| `manage_cookies` / `clear_browsing_data` / `manage_permissions` | cookies, privacy cleanup (confirmed), runtime permissions |
| `mcp__<server>__<tool>` | tools federated from connected MCP servers (Phase 2) |

`voice_browser_control` hands a spoken instruction to the agent loop.
`voice_converse` is not a discrete tool. It is the sidecar's voice conversation mode.

## Voice conversation

The mic button in the sidecar composer (`src/voice/components/VoiceButton.tsx`,
driven by `src/sidecar/hooks/useVoice.ts`) toggles a full spoken conversation:

1. `VOICE_START` makes `src/background/handlers/voice.ts` create an **offscreen
   document** (`src/voice/offscreen/offscreen.ts`) that runs the browser's
   `SpeechRecognition` for STT, since MiniMax has no ASR.
2. Each final transcript goes to the service worker, which calls the LLM with a
   short spoken-style system prompt and the single tool `voice_browser_control`.
3. The reply text goes through MiniMax `t2a_v2` TTS (`src/voice/tts.ts`,
   hex-encoded audio) and is relayed to the offscreen document, which plays it
   through an `AudioPlayer`.
4. The handler broadcasts state (listening, thinking, speaking, listening) and
   interim transcripts to the sidecar as `VOICE_STATE_CHANGE` /
   `VOICE_TRANSCRIPT`.

Messages between the service worker and the offscreen document carry a
`__voiceOffscreen` tag so the handler ignores its own relays when they echo back
through `chrome.runtime.onMessage`. If the user
asks the voice assistant to *do* something, the model calls
`voice_browser_control`, which starts a normal `AgentTask` after
`checkControlBrowserEligibility()` (the `voiceEnabled` / `voiceBrowserControl` settings gate).

## MCP servers (HTTP / SSE)

`src/background/mcp/` connects Model Context Protocol servers over the Streamable
HTTP transport (spec 2025-03-26). Requests are JSON-RPC 2.0 `POST`s and responses
come back as `application/json` or `text/event-stream`. **stdio and `.dxt` are
not supported** (they need a native messaging host, impossible in a pure MV3
extension).

- **Options → MCP Servers** has a one-click **Marketplace** (`src/shared/mcp/catalog.ts`)
  mirroring the remote MCP servers documented for Claude Code (GitHub, Sentry,
  Linear, Notion, Stripe, Atlassian, …), each tagged **Open** / **API key** /
  **OAuth**. Open servers install directly; API-key servers take a pasted
  `Authorization` header; OAuth servers are listed for parity but only connect if
  they also accept a static token (no OAuth login flow yet). `/sse` (legacy
  transport) entries are retried against the Streamable HTTP `/mcp` path by the
  client. Plus a manual add. Configs persist to `chrome.storage.local` key
  `mcp.servers`; enabled servers reconnect on service-worker startup
  (`initMcp()` in `sw.ts`).
- `McpRegistry` (`registry.ts`) discovers each server's tools via `tools/list` and
  exposes them namespaced `mcp__<server-slug>__<tool>`.
- `src/background/agent/loop.ts` appends `mcpRegistry.toolDefs()` to `BROWSER_TOOLS`
  for every step; `executor.ts` routes any `mcp__…` call with no local handler to
  `mcpRegistry.callTool()`.
- IPC: `ADD_STDIO_MCP_SERVER` (payload `{ name, url, headers?, transport:'http'|'sse' }`),
  `REMOVE_/UPDATE_STDIO_MCP_SERVER`, `GET_STDIO_MCP_SERVERS`, `GET_MCP_TOOLS`,
  `CALL_MCP_TOOL`, all handled by `src/background/handlers/mcp.ts`.

## create_file

Writes a generated file to the user's Downloads folder.

The agent loop runs the tool handler in the **MV3 service worker**, which has no
`document` and no `URL.createObjectURL`, so a DOM-based `<a download>` + blob URL
pattern cannot run here. Instead:

1. Build content in memory (text via `TextEncoder`, or decoded from base64).
2. Encode it into a self-contained `data:<mime>;base64,…` URL.
3. Hand that to `chrome.downloads.download({ url, filename, saveAs, conflictAction: 'uniquify' })`.

The `downloads` / `downloads.ui` permissions are already declared in
`src/manifest.json`. `src/shared/util/download.ts` still provides the DOM-based
`downloadBlob` helper for code that runs in a page context (sidecar,
overlay, content script).

### Schema

```jsonc
{
  "fileName":      "string (required), basename only",
  "content":       "string, UTF-8 text (text formats)",
  "contentBase64": "string, binary payload (PNGs, PDFs, …)",
  "mime":          "string, defaults to text/plain;charset=utf-8",
  "saveAs":        "boolean, show a Save As dialog (default false)"
}
```

### Guards

- `sanitizeFilename` strips directory parts and any character not allowed by
  the browser (`/`, `\`, `:`, `*`, `?`, `"`, `<`, `>`, `|`, control chars).
- `isSafeMime` refuses `text/html`, `image/svg+xml`, `application/xhtml+xml`,
  `application/xml`, `text/xml`, anything ending in `javascript`,
  `application/x-javascript`, `application/ecmascript`,
  `text/javascript`, and any `application/vnd.microsoft.*`.
- The agent should call `create_file` only with content it generated from the
  user's request, never with raw bytes fetched from an arbitrary URL without
  user opt-in (use the `download` tool for that case).

### Examples

```jsonc
// Markdown summary
{ "fileName": "notes.md", "content": "# Notes\n…", "mime": "text/markdown" }

// CSV table
{ "fileName": "tasks.csv", "content": "name,status\n…", "mime": "text/csv" }

// JSON config
{ "fileName": "config.json", "content": "{ \"theme\": \"dark\" }", "mime": "application/json" }

// Image (binary)
{ "fileName": "chart.png", "contentBase64": "iVBORw0KGgo…", "mime": "image/png" }
```

### Result envelope

```jsonc
{
  "ok": true,
  "fileName": "notes.md",
  "bytes": 1234,
  "mime": "text/markdown",
  "downloadId": 42,
  "trigger": "chrome.downloads",
  "message": "Saved notes.md to your downloads."
}
```

On refusal:

```jsonc
{ "ok": false, "error": "Refusing to write file with unsafe MIME type \"text/html\"…" }
```
