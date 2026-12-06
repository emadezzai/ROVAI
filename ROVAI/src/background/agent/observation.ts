import type Anthropic from '@anthropic-ai/sdk';
import { createScopedLogger } from '../../shared/logger';
import { captureVisibleTab } from '../capture/screenshot';

const log = createScopedLogger('agent/observation');

// Tools that mutate the user's page or tabs. After any of them the model must
// see the real post-action state — never trust the tool's own claim, always re-read.
export const BROWSER_MUTATING_TOOLS = new Set([
  'browser_act',
  'browser_act_batch',
  'browser_navigate',
  'navigate',
  'open_page',
  'manage_tab',
  'close_browser_tabs',
  'close_tabs',
  'group_open_browser_tabs',
  'group_tabs',
  'ungroup_open_browser_tabs',
  'ungroup_tabs',
]);

// Read-only tools that observe the user's page/tab.
export const PAGE_READER_TOOLS = new Set([
  'browser_read',
  'page_snapshot',
  'take_snapshot',
  'get_page_html',
  'find_elements',
  'find_by_role',
  'find_by_text',
  'take_screenshot',
  'capture_visible_tab',
  'get_selection',
  'tab_digest',
]);

// A turn that used any of these is a browser task: it must not end on
// assistant text alone — it needs a verified `task_complete`. The completion
// tool itself is included so a rejected completion still engages the contract.
export const PAGE_TASK_TOOLS = new Set([
  ...BROWSER_MUTATING_TOOLS,
  ...PAGE_READER_TOOLS,
  'task_complete',
]);

// After these, feed the model a fresh observation (state read + screenshot).
export const OBSERVE_AFTER_TOOLS = new Set([...BROWSER_MUTATING_TOOLS, 'task_complete']);

export interface BrowserObservation {
  blocks: Anthropic.ContentBlockParam[];
  readSucceeded: boolean;
}

export async function getTabContextLines(tabIds: Iterable<number>): Promise<string> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.get) return 'Tab context unavailable.';
  const tabs: string[] = [];
  for (const tabId of new Set(tabIds)) {
    if (tabId == null || tabId < 0) continue;
    try {
      const tab = await chrome.tabs.get(tabId);
      tabs.push(
        JSON.stringify({
          tabId: tab.id,
          title: tab.title || '',
          url: tab.url || '',
          active: Boolean(tab.active),
          status: tab.status || 'unknown',
          pinned: Boolean(tab.pinned),
          windowId: tab.windowId,
        }),
      );
    } catch {
      /* tab closed between observations */
    }
  }
  return tabs.length ? `Task tab context:\n${tabs.join('\n')}` : 'Task tab context: no readable tabs.';
}

// One observation = fresh page read (via the caller's tool path) + a real
// screenshot of the tab the action touched. Shared by AgentTask and the
// sidecar chat loop so both see the same post-action world.
export async function captureBrowserObservation(options: {
  label: string;
  tabIds: Iterable<number>;
  screenshotTabId?: number | null;
  read: () => Promise<{ ok: boolean; text: string }>;
}): Promise<BrowserObservation> {
  const { label, tabIds, screenshotTabId, read } = options;
  const blocks: Anthropic.ContentBlockParam[] = [];
  const tabContext = await getTabContextLines(tabIds);
  let readSucceeded = false;
  try {
    const r = await read();
    readSucceeded = r.ok;
    blocks.push({ type: 'text', text: `${label}\n${tabContext}\n${r.text}` });
  } catch (err) {
    blocks.push({
      type: 'text',
      text: `${label}\nUnable to read the page after this action: ${
        err instanceof Error ? err.message : String(err)
      }`,
    });
  }

  if (screenshotTabId != null) {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const dataUrl = await Promise.race([
        captureVisibleTab(screenshotTabId, {
          format: 'jpeg',
          quality: 40,
          nonce: Date.now(),
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('Observation screenshot timed out')), 5000);
        }),
      ]);
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        blocks.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: match[1] as 'image/jpeg' | 'image/png' | 'image/webp',
            data: match[2],
          },
        });
      }
    } catch (err) {
      log.warn('Observation screenshot failed:', err);
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }

  return { blocks, readSucceeded };
}
