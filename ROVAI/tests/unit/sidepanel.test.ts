import { describe, it, expect, beforeEach, vi } from 'vitest';

import {
  openSidePanelForTab,
  forgetSidePanelTab,
  initSidePanel,
} from '../../src/background/sidepanel';

// Chrome drops the user gesture across any await, so sidePanel.open() has to be
// issued in the same task as the click — nothing may be awaited before it.
const calls: string[] = [];
let sessionStore: Record<string, unknown>;

function setupChrome(): void {
  calls.length = 0;
  sessionStore = {};
  (globalThis as any).chrome = {
    tabs: { onActivated: { addListener: vi.fn() }, onRemoved: { addListener: vi.fn() } },
    sidePanel: {
      setPanelBehavior: vi.fn(async () => {}),
      setOptions: vi.fn(async () => {
        calls.push('setOptions');
      }),
      open: vi.fn(async () => {
        calls.push('open');
      }),
    },
    storage: {
      session: {
        get: vi.fn(async (k: string) => {
          calls.push('storage.get');
          return { [k]: sessionStore[k] };
        }),
        set: vi.fn(async (o: Record<string, unknown>) => {
          calls.push('storage.set');
          Object.assign(sessionStore, o);
        }),
      },
    },
  };
}

describe('openSidePanelForTab', () => {
  beforeEach(setupChrome);

  it('calls open() synchronously, without awaiting anything first', () => {
    openSidePanelForTab(7);
    // Both sidePanel calls are issued before anything else in the same task —
    // the storage bookkeeping trails behind them.
    expect(calls.slice(0, 2)).toEqual(['setOptions', 'open']);
  });

  it('enables the panel for that tab and opens it', async () => {
    await openSidePanelForTab(7);
    expect(chrome.sidePanel.setOptions).toHaveBeenCalledWith({
      tabId: 7,
      path: 'src/sidecar/index.html',
      enabled: true,
    });
    expect(chrome.sidePanel.open).toHaveBeenCalledWith({ tabId: 7 });
  });

  it('does not reject when open() fails for lack of a gesture', async () => {
    (chrome.sidePanel.open as any).mockRejectedValueOnce(new Error('user gesture'));
    await expect(openSidePanelForTab(7)).resolves.toBe(false);
  });

  it('resolves true when open() succeeds', async () => {
    await expect(openSidePanelForTab(7)).resolves.toBe(true);
  });

  it('remembers the tab so a switch back re-enables it', async () => {
    await openSidePanelForTab(7);
    await vi.waitFor(() => expect(sessionStore['sidepanel.openedTabs']).toEqual([7]));
  });

  it('forgetting a tab disables the panel there', async () => {
    await openSidePanelForTab(7);
    await vi.waitFor(() => expect(sessionStore['sidepanel.openedTabs']).toEqual([7]));
    await forgetSidePanelTab(7);
    expect(sessionStore['sidepanel.openedTabs']).toEqual([]);
    expect(chrome.sidePanel.setOptions).toHaveBeenLastCalledWith({ tabId: 7, enabled: false });
  });

  it('is a no-op without a tab id', () => {
    openSidePanelForTab(undefined);
    expect(calls).toEqual([]);
  });
});

describe('initSidePanel', () => {
  beforeEach(setupChrome);

  it('disables the global panel entry so untouched tabs show nothing', () => {
    initSidePanel();
    expect(chrome.sidePanel.setOptions).toHaveBeenCalledWith({ enabled: false });
    expect(chrome.sidePanel.setPanelBehavior).toHaveBeenCalledWith({
      openPanelOnActionClick: false,
    });
  });

  it('disables the panel on tabs it was never opened on', async () => {
    initSidePanel();
    const onActivated = (chrome.tabs.onActivated.addListener as any).mock.calls[0][0];

    await openSidePanelForTab(7);
    await vi.waitFor(() => expect(sessionStore['sidepanel.openedTabs']).toEqual([7]));

    await onActivated({ tabId: 9 });
    // No path when disabling — a path would keep the entry registered there.
    expect(chrome.sidePanel.setOptions).toHaveBeenLastCalledWith({ tabId: 9, enabled: false });

    await onActivated({ tabId: 7 });
    expect(chrome.sidePanel.setOptions).toHaveBeenLastCalledWith({
      tabId: 7,
      path: 'src/sidecar/index.html',
      enabled: true,
    });
  });
});
