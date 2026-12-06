# Developer and tool API reference

## Background IPC messages

The background service worker communicates across content scripts and sidecar panels via strongly typed messages:

- `AGENT_TASK_START`: Dispatches an autonomous agent goal to the runner.
- `AGENT_TASK_STOP`: Aborts or pauses a running automation task.
- `EXECUTE_TOOL`: Invokes a registered browser tool (DOM click, type, scroll, capture).
- `CDP_CAPTURE_SCREENSHOT`: Takes a viewport or full-page screenshot using Chrome DevTools Protocol.
- `AUTH_VERIFY_KEY`: Verifies encrypted API keys with the MiniMax backend.

## Tool registry

Register tools in `src/background/tools/index.ts`:

- `click_element({ selector: string })`: Clicks element identified by CSS selector.
- `fill_element({ selector: string, value: string })`: Types text into form fields.
- `scroll_page({ direction: 'up' | 'down', amount: number })`: Scrolls the viewport.
- `capture_page({ fullPage: boolean })`: Captures visual and text state of active tab.
