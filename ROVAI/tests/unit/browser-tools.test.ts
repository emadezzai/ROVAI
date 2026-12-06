import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get as getTool } from '../../src/background/tools/registry';
import { createToolContext } from '../../src/background/tools/context';
import type { ToolContext } from '../../src/background/tools/context';
import '../../src/background/tools/manage-tab';
import '../../src/background/tools/ungroup-tabs';
import '../../src/background/tools/list-tab-groups';
import '../../src/background/tools/list-bookmarks';
import '../../src/background/tools/get-page-html';
import '../../src/background/tools/get-selection';
import '../../src/background/tools/find-elements';
import '../../src/background/tools/clear-browsing-data';
import '../../src/background/tools/manage-permissions';

function h(name: string) {
  const t = getTool(name);
  if (!t) throw new Error(`${name} not registered`);
  return t.handler;
}

describe('Phase 1 browser tools', () => {
  let ctx: ToolContext;

  beforeEach(() => {
    ctx = createToolContext({ taskId: 'test', activeTabId: 7 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as any).chrome;
  });

  describe('manage_tab', () => {
    it('lists tabs', async () => {
      (globalThis as any).chrome = {
        tabs: {
          query: vi.fn().mockResolvedValue([
            { id: 1, title: 'A', url: 'https://a.com', active: true, pinned: false, groupId: -1, windowId: 1 },
            { id: 2, title: 'B', url: 'https://b.com', active: false, pinned: true, groupId: 5, windowId: 1 },
          ]),
        },
      };
      const res: any = await h('manage_tab')({ action: 'list' }, ctx);
      expect(res.ok).toBe(true);
      expect(res.count).toBe(2);
      expect(res.tabs[1]).toMatchObject({ tabId: 2, pinned: true, groupId: 5 });
    });

    it('goes back on the active tab when no tabId given', async () => {
      const goBack = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).chrome = { tabs: { goBack, query: vi.fn().mockResolvedValue([{ id: 7 }]) } };
      const res: any = await h('manage_tab')({ action: 'back' }, ctx);
      expect(res.ok).toBe(true);
      expect(goBack).toHaveBeenCalledWith(7);
    });

    it('switches tab and focuses window', async () => {
      const update = vi.fn().mockResolvedValue({ id: 2, url: 'https://b.com', windowId: 3 });
      const winUpdate = vi.fn().mockResolvedValue({});
      (globalThis as any).chrome = { tabs: { update }, windows: { update: winUpdate } };
      const res: any = await h('manage_tab')({ action: 'switch', tabId: 2 }, ctx);
      expect(res.ok).toBe(true);
      expect(update).toHaveBeenCalledWith(2, { active: true });
      expect(winUpdate).toHaveBeenCalledWith(3, { focused: true });
    });

    it('rejects unknown action', async () => {
      (globalThis as any).chrome = { tabs: { update: vi.fn(), query: vi.fn().mockResolvedValue([{ id: 7 }]) } };
      const res: any = await h('manage_tab')({ action: 'frobnicate', tabId: 1 }, ctx);
      expect(res.ok).toBe(false);
    });
  });

  describe('ungroup_open_browser_tabs', () => {
    it('calls chrome.tabs.ungroup', async () => {
      const ungroup = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).chrome = { tabs: { ungroup } };
      const res: any = await h('ungroup_open_browser_tabs')({ tab_ids: [1, 2] }, ctx);
      expect(res.ok).toBe(true);
      expect(res.count).toBe(2);
      expect(ungroup).toHaveBeenCalledWith([1, 2]);
    });

    it('errors without ids', async () => {
      const res: any = await h('ungroup_open_browser_tabs')({}, ctx);
      expect(res.ok).toBe(false);
    });
  });

  describe('list_tab_groups', () => {
    it('maps groups to id/title/color/tabIds', async () => {
      (globalThis as any).chrome = {
        tabGroups: { query: vi.fn().mockResolvedValue([{ id: 5, title: 'Work', color: 'blue', windowId: 1 }]) },
        tabs: { query: vi.fn().mockResolvedValue([{ id: 2, groupId: 5 }, { id: 3, groupId: -1 }]) },
      };
      const res: any = await h('list_tab_groups')({}, ctx);
      expect(res.ok).toBe(true);
      expect(res.groups[0]).toMatchObject({ id: 5, title: 'Work', color: 'blue', tabIds: [2] });
    });
  });

  describe('list_bookmarks', () => {
    it('flattens the bookmark tree', async () => {
      (globalThis as any).chrome = {
        bookmarks: {
          getTree: vi.fn().mockResolvedValue([
            { id: '0', children: [{ id: '1', title: 'root', children: [{ id: '2', title: 'GH', url: 'https://github.com' }] }] },
          ]),
        },
      };
      const res: any = await h('list_bookmarks')({}, ctx);
      expect(res.ok).toBe(true);
      expect(res.count).toBe(1);
      expect(res.bookmarks[0].url).toBe('https://github.com');
    });
  });

  describe('get_page_html', () => {
    it('returns truncated html with length + truncated flag', async () => {
      (globalThis as any).chrome = {
        tabs: { query: vi.fn().mockResolvedValue([{ id: 7 }]) },
        scripting: { executeScript: vi.fn().mockResolvedValue([{ result: '<html>' + 'x'.repeat(50) + '</html>' }]) },
      };
      const res: any = await h('get_page_html')({ max_chars: 10 }, ctx);
      expect(res.ok).toBe(true);
      expect(res.truncated).toBe(true);
      expect(res.html.length).toBe(10);
      expect(res.length).toBeGreaterThan(10);
    });
  });

  describe('get_selection', () => {
    it('returns selection payload from executeScript', async () => {
      (globalThis as any).chrome = {
        tabs: { query: vi.fn().mockResolvedValue([{ id: 7 }]) },
        scripting: {
          executeScript: vi.fn().mockResolvedValue([
            { result: { text: 'hello', html: '<b>hello</b>', url: 'https://x.com', title: 'X' } },
          ]),
        },
      };
      const res: any = await h('get_selection')({}, ctx);
      expect(res).toMatchObject({ ok: true, text: 'hello', hasSelection: true });
    });
  });

  describe('find_elements', () => {
    it('requires at least one matcher', async () => {
      const res: any = await h('find_elements')({}, ctx);
      expect(res.ok).toBe(false);
    });

    it('passes matchers to executeScript and returns elements', async () => {
      const executeScript = vi.fn().mockResolvedValue([
        { result: [{ tag: 'button', text: 'Save', selector: 'button#save', interactive: true, rect: { x: 0, y: 0, width: 10, height: 10 }, visible: true }] },
      ]);
      (globalThis as any).chrome = { tabs: { query: vi.fn().mockResolvedValue([{ id: 7 }]) }, scripting: { executeScript } };
      const res: any = await h('find_elements')({ text: 'Save' }, ctx);
      expect(res.ok).toBe(true);
      expect(res.count).toBe(1);
      expect(res.elements[0].selector).toBe('button#save');
      expect(executeScript.mock.calls[0][0].args[0]).toMatchObject({ text: 'Save', limit: 20 });
    });
  });

  describe('clear_browsing_data', () => {
    it('maps dataTypes + since window and calls browsingData.remove', async () => {
      const remove = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).chrome = { browsingData: { remove } };
      const res: any = await h('clear_browsing_data')({ dataTypes: ['cache', 'cookies'], since: 'day' }, ctx);
      expect(res.ok).toBe(true);
      const [opts, types] = remove.mock.calls[0];
      expect(types).toEqual({ cache: true, cookies: true });
      expect(typeof opts.since).toBe('number');
      expect(opts.since).toBeLessThan(Date.now());
    });

    it('defaults to cache/hour', async () => {
      const remove = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).chrome = { browsingData: { remove } };
      await h('clear_browsing_data')({}, ctx);
      expect(remove.mock.calls[0][1]).toEqual({ cache: true });
    });
  });

  describe('manage_permissions', () => {
    it('checks contains', async () => {
      (globalThis as any).chrome = { permissions: { contains: vi.fn().mockResolvedValue(true) } };
      const res: any = await h('manage_permissions')({ action: 'has', permissions: ['bookmarks'] }, ctx);
      expect(res).toMatchObject({ ok: true, granted: true });
    });

    it('lists all', async () => {
      (globalThis as any).chrome = { permissions: { getAll: vi.fn().mockResolvedValue({ permissions: ['tabs'], origins: ['<all_urls>'] }) } };
      const res: any = await h('manage_permissions')({ action: 'list' }, ctx);
      expect(res.permissions).toEqual(['tabs']);
    });
  });
});
