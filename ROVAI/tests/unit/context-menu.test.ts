import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  registerContextMenus,
  initContextMenus,
  scheduleMenuRebuild,
  MENU_PARENT_ID,
  MENU_SELECTION_ID,
} from '../../src/background/context-menu';

describe('context menus', () => {
  const created: unknown[] = [];
  let clickHandler: ((info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) => void) | null = null;

  beforeEach(() => {
    created.length = 0;
    clickHandler = null;
    vi.stubGlobal('chrome', {
      contextMenus: {
        removeAll: vi.fn((cb?: () => void) => cb?.()),
        create: vi.fn((def: unknown) => created.push(def)),
        onClicked: { addListener: vi.fn((fn: typeof clickHandler) => { clickHandler = fn; }) },
      },
      runtime: { lastError: null },
      sidePanel: {
        setOptions: vi.fn(() => Promise.resolve()),
        open: vi.fn(async () => {}),
        setPanelBehavior: vi.fn(() => Promise.resolve()),
      },
      storage: { session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
      tabs: { sendMessage: vi.fn() },
    });
  });

  it('registers ROVAI parent submenu with selection/page defaults, pinned skills, and Manage skills', () => {
    registerContextMenus();
    const ids = created.map((c) => (c as { id?: string }).id);
    expect(ids).toContain(MENU_PARENT_ID);
    expect(ids).toContain(MENU_SELECTION_ID);
    expect(ids).toContain('skill:builtin:explain:selection');
    expect(ids).toContain('skill:builtin:summarize:selection');
    expect(ids).toContain('skill:builtin:translate:selection');
    expect(ids).toContain('skill-manage');
  });

  it('rebuilds context menus within 1s on scheduleMenuRebuild', async () => {
    vi.useFakeTimers();
    created.length = 0;
    scheduleMenuRebuild(500);
    await vi.advanceTimersByTimeAsync(700);
    expect(created.length).toBeGreaterThan(2);
    vi.useRealTimers();
  });

  it('broadcasts CONTEXT_ASK with selection prompt on selection click', async () => {
    vi.useFakeTimers();
    initContextMenus();
    expect(clickHandler).not.toBeNull();

    const sent: unknown[] = [];
    (globalThis as { chrome?: unknown }).chrome = {
      ...(globalThis as { chrome: object }).chrome,
      runtime: {
        lastError: null,
        sendMessage: vi.fn((m: unknown) => { sent.push(m); return Promise.resolve(); }),
        getPlatformInfo: vi.fn(),
      },
    };

    clickHandler!(
      { menuItemId: MENU_SELECTION_ID, selectionText: 'hello world', pageUrl: 'https://x.test' } as chrome.contextMenus.OnClickData,
      { id: 42, url: 'https://x.test' } as chrome.tabs.Tab,
    );

    await vi.advanceTimersByTimeAsync(400);
    expect(sent.some((m) => (m as { type?: string }).type === 'CONTEXT_ASK')).toBe(true);
    const ask = sent.find((m) => (m as { type?: string }).type === 'CONTEXT_ASK') as { payload: { prompt: string; selection: { text: string } } };
    expect(ask.payload.prompt).toContain('hello world');
    expect(ask.payload.selection.text).toBe('hello world');
    vi.useRealTimers();
  });
});
