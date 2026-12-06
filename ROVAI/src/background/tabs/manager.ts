export interface OpenTabOptions {
  active?: boolean;
  windowId?: number;
}

export interface MoveTabOptions {
  windowId?: number;
  index: number;
}

export class TabManager {
  async openTab(url: string, { active = true, windowId }: OpenTabOptions = {}): Promise<chrome.tabs.Tab> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.create) {
      return { id: 101, url, active, windowId: windowId ?? 1 } as unknown as chrome.tabs.Tab;
    }
    const createProperties: chrome.tabs.CreateProperties = { url, active };
    if (windowId !== undefined) {
      createProperties.windowId = windowId;
    }
    return await chrome.tabs.create(createProperties);
  }

  async closeTabs(tabIds: number | number[]): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.remove) {
      return;
    }
    const ids = Array.isArray(tabIds) ? tabIds : [tabIds];
    if (ids.length === 0) return;
    await chrome.tabs.remove(ids);
  }

  async navigateTab(tabId: number, url: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
      return;
    }
    await chrome.tabs.update(tabId, { url });
    await this.waitForLoad(tabId);
  }

  async getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      return undefined;
    }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  async getTab(tabId: number): Promise<chrome.tabs.Tab> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.get) {
      return { id: tabId, url: 'about:blank' } as unknown as chrome.tabs.Tab;
    }
    return await chrome.tabs.get(tabId);
  }

  async queryTabs(filter: chrome.tabs.QueryInfo = {}): Promise<chrome.tabs.Tab[]> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      return [];
    }
    return await chrome.tabs.query(filter);
  }

  async duplicateTab(tabId: number): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.duplicate) {
      return undefined;
    }
    return await chrome.tabs.duplicate(tabId);
  }

  async moveTab(tabId: number, { windowId, index }: MoveTabOptions): Promise<chrome.tabs.Tab | chrome.tabs.Tab[]> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.move) {
      return [] as unknown as chrome.tabs.Tab[];
    }
    const moveProperties: chrome.tabs.MoveProperties = { index };
    if (windowId !== undefined) {
      moveProperties.windowId = windowId;
    }
    return await chrome.tabs.move(tabId, moveProperties);
  }

  async pinTab(tabId: number): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
      return { id: tabId, pinned: true } as unknown as chrome.tabs.Tab;
    }
    return await chrome.tabs.update(tabId, { pinned: true });
  }

  async muteTab(tabId: number, muted = true): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
      return { id: tabId, mutedInfo: { muted } } as unknown as chrome.tabs.Tab;
    }
    return await chrome.tabs.update(tabId, { muted });
  }

  async setPinned(tabId: number, pinned: boolean): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
      return { id: tabId, pinned } as unknown as chrome.tabs.Tab;
    }
    return await chrome.tabs.update(tabId, { pinned });
  }

  /** Focus a tab and raise its window. */
  async switchToTab(tabId: number): Promise<chrome.tabs.Tab | undefined> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
      return { id: tabId, active: true } as unknown as chrome.tabs.Tab;
    }
    const tab = await chrome.tabs.update(tabId, { active: true });
    if (tab?.windowId !== undefined && chrome.windows?.update) {
      try {
        await chrome.windows.update(tab.windowId, { focused: true });
      } catch {
        // window may be gone; the tab is still activated
      }
    }
    return tab;
  }

  async goBack(tabId: number): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.goBack) return;
    await chrome.tabs.goBack(tabId);
  }

  async goForward(tabId: number): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.goForward) return;
    await chrome.tabs.goForward(tabId);
  }

  async reloadTab(tabId: number, bypassCache = false): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.reload) return;
    await chrome.tabs.reload(tabId, { bypassCache });
  }

  async waitForLoad(tabId: number, timeout = 30000): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.tabs?.onUpdated) {
      return;
    }

    // Check if the tab is already complete
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab?.status === 'complete') {
        return;
      }
    } catch {
      // Tab might still be initializing, continue to listener
    }

    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;

      const listener = (changedTabId: number, info: { status?: string }) => {
        if (changedTabId === tabId && info.status === 'complete') {
          if (chrome.tabs?.onUpdated) {
            chrome.tabs.onUpdated.removeListener(listener);
          }
          if (timer) clearTimeout(timer);
          resolve();
        }
      };

      chrome.tabs.onUpdated.addListener(listener);

      timer = setTimeout(() => {
        if (chrome.tabs?.onUpdated) {
          chrome.tabs.onUpdated.removeListener(listener);
        }
        reject(new Error('Tab load timeout'));
      }, timeout);
    });
  }
}

export const tabManager = new TabManager();
