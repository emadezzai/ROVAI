import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get as getTool } from '../../src/background/tools/registry';
import {
  createToolContext,
  NO_BACKGROUND_TAB_ERROR,
  PROTECTED_NTP_TAB_ERROR,
} from '../../src/background/tools/context';
import { taskTabTracker } from '../../src/background/agent/task-tabs';
import '../../src/background/tools/navigate';
import '../../src/background/tools/open-page';
import '../../src/background/tools/manage-tab';
import '../../src/background/tools/browser-read';
import '../../src/background/tools/close-tabs';

function h(name: string) {
  const t = getTool(name);
  if (!t) throw new Error(`${name} not registered`);
  return t.handler;
}

const NTP_TAB = 42;

function ntpCtx(overrides: Record<string, unknown> = {}) {
  return createToolContext({
    taskId: 'ntp-turn-1',
    backgroundFromNtp: true,
    protectedTabId: NTP_TAB,
    activeTabId: NTP_TAB,
    ...overrides,
  });
}

describe('NTP background mode (emad 002)', () => {
  beforeEach(() => {
    taskTabTracker.cleanup('ntp-turn-1');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as any).chrome;
    taskTabTracker.cleanup('ntp-turn-1');
  });

  describe('ctx.resolveTabId', () => {
    it('rejects the protected NTP tab even when passed explicitly', async () => {
      const ctx = ntpCtx();
      expect(await ctx.resolveTabId({ tabId: NTP_TAB })).toBeUndefined();
    });

    it('resolves to the last tracked background tab', async () => {
      const ctx = ntpCtx();
      taskTabTracker.trackTab('ntp-turn-1', 10);
      taskTabTracker.trackTab('ntp-turn-1', 11);
      expect(await ctx.resolveTabId()).toBe(11);
    });

    it('returns undefined in background mode with no tracked tab', async () => {
      const ctx = ntpCtx();
      expect(await ctx.resolveTabId()).toBeUndefined();
    });

    it('returns an explicit non-protected tabId', async () => {
      const ctx = ntpCtx();
      expect(await ctx.resolveTabId({ tabId: 99 })).toBe(99);
    });

    it('normal mode keeps the legacy chain (activeTabId → sender → query)', async () => {
      (globalThis as any).chrome = { tabs: { query: vi.fn().mockResolvedValue([{ id: 5 }]) } };
      expect(await createToolContext({ activeTabId: 7 }).resolveTabId()).toBe(7);
      expect(await createToolContext({ sender: { tab: { id: 8 } } as any }).resolveTabId()).toBe(8);
      expect(await createToolContext({}).resolveTabId()).toBe(5);
    });
  });

  describe('navigate', () => {
    it('opens a background tab instead of navigating the NTP tab', async () => {
      const create = vi.fn().mockResolvedValue({ id: 77, url: 'https://x.com' });
      const update = vi.fn();
      (globalThis as any).chrome = { tabs: { create, update, query: vi.fn().mockResolvedValue([]) } };

      const res: any = await h('navigate')({ url: 'https://x.com' }, ntpCtx());
      expect(res.ok).toBe(true);
      expect(res.background).toBe(true);
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
      expect(update).not.toHaveBeenCalledWith(NTP_TAB, expect.anything());
      expect(taskTabTracker.getTabs('ntp-turn-1')).toContain(77);
    });

    it('refuses to navigate the protected NTP tab', async () => {
      const update = vi.fn();
      (globalThis as any).chrome = { tabs: { update } };
      const res: any = await h('navigate')({ url: 'https://x.com', tabId: NTP_TAB }, ntpCtx());
      expect(res.ok).toBe(false);
      expect(res.error).toBe(PROTECTED_NTP_TAB_ERROR);
      expect(update).not.toHaveBeenCalled();
    });

    it('still navigates an explicit background tab in place', async () => {
      const update = vi.fn().mockResolvedValue({});
      (globalThis as any).chrome = { tabs: { update, query: vi.fn() } };
      const res: any = await h('navigate')({ url: 'https://x.com', tabId: 55 }, ntpCtx());
      expect(res.ok).toBe(true);
      expect(update).toHaveBeenCalledWith(55, { url: 'https://x.com' });
    });
  });

  describe('open_page', () => {
    it('forces active:false even when asked to focus', async () => {
      const create = vi.fn().mockResolvedValue({ id: 88, url: 'https://y.com' });
      (globalThis as any).chrome = {
        tabs: { create, query: vi.fn().mockResolvedValue([]), update: vi.fn() },
      };
      const res: any = await h('open_page')({ url: 'https://y.com', active: true }, ntpCtx());
      expect(res.ok).toBe(true);
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
    });

    it('reuses an existing tab without focusing it', async () => {
      const update = vi.fn();
      (globalThis as any).chrome = {
        tabs: {
          query: vi.fn().mockResolvedValue([{ id: 9, url: 'https://y.com' }]),
          update,
          create: vi.fn(),
        },
      };
      const res: any = await h('open_page')({ url: 'https://y.com', active: true }, ntpCtx());
      expect(res.ok).toBe(true);
      expect(res.existing).toBe(true);
      expect(update).not.toHaveBeenCalled();
    });
  });

  describe('manage_tab', () => {
    it('blocks switch in background mode', async () => {
      const res: any = await h('manage_tab')({ action: 'switch', tabId: 5 }, ntpCtx());
      expect(res.ok).toBe(false);
      expect(String(res.error)).toMatch(/steals focus/);
    });

    it('acts on the last tracked background tab when no tabId given', async () => {
      taskTabTracker.trackTab('ntp-turn-1', 66);
      const reload = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).chrome = { tabs: { reload } };
      const res: any = await h('manage_tab')({ action: 'reload' }, ntpCtx());
      expect(res.ok).toBe(true);
      expect(reload).toHaveBeenCalledWith(66, { bypassCache: false });
    });

    it('errors when there is no background tab yet', async () => {
      const res: any = await h('manage_tab')({ action: 'reload' }, ntpCtx());
      expect(res.ok).toBe(false);
      expect(res.error).toBe(NO_BACKGROUND_TAB_ERROR);
    });
  });

  describe('browser_read', () => {
    it('reads the tracked background tab, not the NTP tab', async () => {
      taskTabTracker.trackTab('ntp-turn-1', 77);
      const sendMessage = vi.fn().mockResolvedValue({ ok: true, url: 'https://x.com', title: 'X', innerText: 'hello' });
      const get = vi.fn().mockResolvedValue({ id: 77, status: 'complete' });
      (globalThis as any).chrome = { tabs: { get, sendMessage } };
      const res: any = await h('browser_read')({}, ntpCtx());
      expect(res.ok).toBe(true);
      expect(sendMessage).toHaveBeenCalledWith(77, expect.anything());
    });

    it('returns a corrective error with no background tab', async () => {
      const res: any = await h('browser_read')({}, ntpCtx());
      expect(res.ok).toBe(false);
      expect(res.error).toBe(NO_BACKGROUND_TAB_ERROR);
    });
  });

  describe('close_tabs', () => {
    it('refuses to close the protected NTP tab', async () => {
      const remove = vi.fn();
      (globalThis as any).chrome = { tabs: { remove } };
      const res: any = await h('close_tabs')({ tabIds: [NTP_TAB], askConfirmation: false }, ntpCtx());
      expect(res.ok).toBe(false);
      expect(res.error).toBe(PROTECTED_NTP_TAB_ERROR);
      expect(remove).not.toHaveBeenCalled();
    });
  });
});
