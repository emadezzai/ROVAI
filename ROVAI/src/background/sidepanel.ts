// Tab-scoped side panel.
//
// Chrome's side panel is per-window: open it once and it shows on every tab of
// that window. Users want it only on the tab where they opened it.
//
//   - manifest.json deliberately has NO side_panel.default_path: a default path
//     registers a global panel entry that outranks per-tab enabled:false, and
//     the panel then leaks onto every tab. The path is registered per tab here.
//   - the global entry is explicitly disabled at startup, so a tab nobody
//     opened the panel on shows nothing.
//   - openPanelOnActionClick: false → the toolbar click reaches
//     chrome.action.onClicked so we can scope it.
//   - opening enables + opens the panel for that one tab. NOTHING may be
//     awaited before open(): Chrome drops the user gesture across any await —
//     setOptions() included — and open() then throws. So setOptions is fired
//     without awaiting (extension calls from one context reach the browser in
//     order, so the panel is enabled by the time open() is handled) and the
//     storage bookkeeping happens after.
//   - closing the tab forgets it.

const PANEL_PATH = 'src/sidecar/index.html';
const STORE_KEY = 'sidepanel.openedTabs';
let fallbackWindowId: number | null = null;

/**
 * Fallback when Chrome rejects `chrome.sidePanel.open()` (e.g. clicks from a
 * webpage content script's inline popover). Opens the full ROVAI Sidecar in a
 * right-docked popup window bound to `tabId` so the action runs automatically
 * without forcing the user to manually click the toolbar icon.
 */
export async function openSidecarFallbackWindow(tabId: number | undefined | null): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.windows?.create || !chrome.runtime?.getURL) {
    return false;
  }

  if (fallbackWindowId != null) {
    try {
      const existing = await chrome.windows.get(fallbackWindowId);
      if (existing?.id != null) {
        await chrome.windows.update(existing.id, { focused: true });
        return true;
      }
    } catch {
      fallbackWindowId = null;
    }
  }

  let left: number | undefined;
  let top: number | undefined;
  let height = 760;
  const width = 420;
  try {
    const tab = tabId != null && chrome.tabs?.get ? await chrome.tabs.get(tabId).catch(() => null) : null;
    const hostWin =
      tab?.windowId != null && chrome.windows?.get
        ? await chrome.windows.get(tab.windowId).catch(() => null)
        : chrome.windows?.getLastFocused
          ? await chrome.windows.getLastFocused().catch(() => null)
          : null;
    if (hostWin) {
      height = Math.max(560, (hostWin.height ?? 800) - 40);
      top = (hostWin.top ?? 40) + 20;
      left = Math.max(0, (hostWin.left ?? 0) + (hostWin.width ?? 1280) - width);
    }
  } catch {
    /* use default geometry */
  }

  const query = tabId != null ? `?tabId=${encodeURIComponent(String(tabId))}` : '';
  const url = chrome.runtime.getURL(`${PANEL_PATH}${query}`);
  try {
    const created = await chrome.windows.create({
      url,
      type: 'popup',
      width,
      height,
      ...(typeof left === 'number' ? { left } : {}),
      ...(typeof top === 'number' ? { top } : {}),
      focused: true,
    });
    fallbackWindowId = created?.id ?? null;
    return fallbackWindowId != null;
  } catch (err) {
    console.warn('[sidepanel] fallback window open failed:', String(err));
    return false;
  }
}

async function loadOpened(): Promise<Set<number>> {
  try {
    const r = (await chrome.storage.session.get(STORE_KEY)) as Record<string, unknown>;
    return new Set<number>((r[STORE_KEY] as number[]) ?? []);
  } catch {
    return new Set();
  }
}

async function saveOpened(s: Set<number>): Promise<void> {
  try {
    await chrome.storage.session.set({ [STORE_KEY]: [...s] });
  } catch {
    /* session storage unavailable */
  }
}

async function setEnabled(tabId: number, enabled: boolean): Promise<void> {
  try {
    // Passing a path together with enabled:false keeps the entry registered on
    // that tab — disable is path-less on purpose.
    await chrome.sidePanel.setOptions(
      enabled ? { tabId, path: PANEL_PATH, enabled: true } : { tabId, enabled: false },
    );
  } catch {
    /* tab may be gone */
  }
}

async function rememberTab(tabId: number): Promise<void> {
  const opened = await loadOpened();
  if (!opened.has(tabId)) {
    opened.add(tabId);
    await saveOpened(opened);
  }
}

/** Stop showing the panel on a tab (closed there / tab gone). */
export async function forgetSidePanelTab(tabId: number | undefined | null): Promise<void> {
  if (tabId == null) return;
  const opened = await loadOpened();
  if (opened.delete(tabId)) await saveOpened(opened);
  await setEnabled(tabId, false);
}

/**
 * Enable + open the panel on a tab. Must be called synchronously from a
 * user-gesture handler (toolbar click, keyboard command) — it awaits nothing
 * before open(), and neither may the caller.
 *
 * Never rejects; the returned promise settles when open() has been handled.
 */
export function openSidePanelForTab(tabId: number | undefined | null): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.sidePanel || tabId == null) return Promise.resolve(false);

  // Fire-and-forget: awaiting this would consume the gesture that open() needs.
  chrome.sidePanel.setOptions({ tabId, path: PANEL_PATH, enabled: true }).catch(() => {
    /* tab may be gone */
  });

  const opening = Promise.race<boolean>([
    chrome.sidePanel
      .open({ tabId })
      .then(() => true)
      .catch((err: unknown) => {
        // No user gesture here — the panel is enabled, so the next toolbar click
        // will show it.
        console.warn('[sidepanel] open() skipped:', String(err));
        return false;
      }),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1200)),
  ]);

  void rememberTab(tabId);
  return opening;
}

export function initSidePanel(): void {
  if (typeof chrome === 'undefined' || !chrome.sidePanel) return;

  chrome.sidePanel.setPanelBehavior?.({ openPanelOnActionClick: false }).catch(() => {});

  // Off by default everywhere; openSidePanelForTab() turns it on per tab.
  chrome.sidePanel.setOptions({ enabled: false }).catch(() => {});

  // Enable the panel on tabs it was opened on, disable it elsewhere. The
  // toolbar-click handler re-enables the current tab before opening, so a
  // disabled tab can still be opened on demand.
  chrome.tabs.onActivated?.addListener(async ({ tabId }) => {
    const opened = await loadOpened();
    await setEnabled(tabId, opened.has(tabId));
  });

  chrome.tabs.onRemoved?.addListener((tabId) => {
    forgetSidePanelTab(tabId).catch(() => {});
  });

  chrome.windows?.onRemoved?.addListener((winId) => {
    if (winId === fallbackWindowId) {
      fallbackWindowId = null;
    }
  });
}
