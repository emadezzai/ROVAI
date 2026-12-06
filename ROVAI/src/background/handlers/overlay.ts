import { createScopedLogger } from '../../shared/logger';
import { state, addOverlay, getOverlay, removeOverlay, broadcast, sendToTab } from '../state';
import { MSG } from '../../shared/ipc/types';
import { persistOverlay, clearPersistedOverlay } from '../recovery';

const log = createScopedLogger('handlers/overlay');

export interface StartOverlayOptions {
  isPaused?: boolean;
  simpleMode?: boolean;
  createTab?: boolean;
  status?: string;
  owner?: string;
}

/**
 * Start the overlay on a tab:
 * - records active overlay in state
 * - sends START_OVERLAY to the tab content script
 * - broadcasts to any connected 'overlay' ports
 * - optionally opens a standalone tab if requested
 */
export async function startOverlay(
  tabId: number,
  options: StartOverlayOptions = {},
): Promise<{ ok: boolean; tabId: number }> {
  log.info(`startOverlay tabId=${tabId}`, options);

  let viewTabId: number | undefined;
  if (options.createTab && typeof chrome !== 'undefined' && chrome.tabs?.create) {
    try {
      const url = chrome.runtime.getURL('src/overlay/index.html');
      const tab = await chrome.tabs.create({ url, active: false });
      viewTabId = tab.id;
    } catch (err) {
      log.warn('Could not create overlay tab', err);
    }
  }

  // Pin the controlled tab so the agent's workspace is visually marked
  // and can't be swept into the tab strip. Restore the prior state on stop.
  let wasPinned: boolean | undefined;
  if (typeof chrome !== 'undefined' && chrome.tabs?.update && chrome.tabs?.get) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab && !tab.pinned) {
        wasPinned = false;
        await chrome.tabs.update(tabId, { pinned: true });
      }
    } catch {
      /* tab may be gone or unpinnable */
    }
  }

  const initialStatus = options.status ?? 'Working';
  addOverlay(tabId, {
    tabId,
    isPaused: Boolean(options.isPaused),
    simpleMode: options.simpleMode,
    status: initialStatus,
    viewTabId,
    wasPinned,
    createdAt: Date.now(),
  });
  await persistOverlay(tabId, options.owner ?? 'overlay').catch(() => {});

  // Notify tab content script
  await sendToTab(tabId, {
    type: MSG.START_OVERLAY,
    payload: {
      isPaused: Boolean(options.isPaused),
      simpleMode: options.simpleMode,
      status: initialStatus,
    },
  });

  // Broadcast to long-lived overlay ports
  broadcast('overlay', {
    type: MSG.START_OVERLAY,
    payload: {
      tabId,
      isPaused: Boolean(options.isPaused),
      simpleMode: options.simpleMode,
      status: initialStatus,
    },
  });

  return { ok: true, tabId };
}

/**
 * Stop overlay on a tab:
 * - sends STOP_OVERLAY to content script
 * - removes active overlay from state
 * - closes standalone tab if one was created
 */
export async function stopOverlay(tabId: number): Promise<{ ok: boolean; tabId: number }> {
  log.info(`stopOverlay tabId=${tabId}`);
  const existing = getOverlay(tabId);

  if (existing?.viewTabId && typeof chrome !== 'undefined' && chrome.tabs?.remove) {
    try {
      await chrome.tabs.remove(existing.viewTabId);
    } catch {
      /* already closed */
    }
  }

  // Unpin only if we were the ones who pinned it.
  if (existing?.wasPinned === false && typeof chrome !== 'undefined' && chrome.tabs?.update) {
    try {
      await chrome.tabs.update(tabId, { pinned: false });
    } catch {
      /* tab may be gone */
    }
  }

  removeOverlay(tabId);
  await clearPersistedOverlay(tabId).catch(() => {});

  await sendToTab(tabId, {
    type: MSG.STOP_OVERLAY,
    payload: { tabId },
  });

  broadcast('overlay', {
    type: MSG.STOP_OVERLAY,
    payload: { tabId },
  });

  return { ok: true, tabId };
}

/**
 * Broadcast status update to active overlays (content script and ports)
 */
export async function updateStatus(
  tabId: number,
  status: string,
): Promise<{ ok: boolean }> {
  log.debug(`updateStatus tabId=${tabId} status=${status}`);
  const existing = getOverlay(tabId);
  if (existing) {
    existing.status = status;
  }

  const payload = { status, tabId, taskId: state.currentTaskId };

  await sendToTab(tabId, {
    type: MSG.OVERLAY_TASK_STATUS_UPDATE,
    payload,
  });

  broadcast('overlay', {
    type: MSG.OVERLAY_TASK_STATUS_UPDATE,
    payload,
  });

  return { ok: true };
}

/**
 * Trigger visual click ripple feedback on overlay
 */
export async function showClickFeedback(
  tabId: number,
  x: number,
  y: number,
): Promise<{ ok: boolean }> {
  const payload = { x, y, tabId };

  await sendToTab(tabId, {
    type: MSG.OVERLAY_CLICK_FEEDBACK,
    payload,
  });

  broadcast('overlay', {
    type: MSG.OVERLAY_CLICK_FEEDBACK,
    payload,
  });

  return { ok: true };
}

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`overlay ${msg.type}`, msg.payload);
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};
  const tabId = (payload.tabId as number | undefined) ?? sender.tab?.id ?? state.sidecarTabId ?? 0;

  switch (msg.type) {
    case MSG.START_OVERLAY:
    case 'START_OVERLAY':
      return startOverlay(tabId, payload as StartOverlayOptions);

    case MSG.STOP_OVERLAY:
    case 'STOP_OVERLAY':
      return stopOverlay(tabId);

    // Content scripts re-run on every navigation and lose the injected DOM.
    // On navigation, the fresh script asks for the tab's overlay state and re-mounts it.
    case MSG.GET_OVERLAY_STATE:
    case 'GET_OVERLAY_STATE': {
      const overlay = sender.tab?.id != null ? getOverlay(sender.tab.id) : undefined;
      return { ok: true, overlay: overlay ?? null };
    }

    case MSG.OVERLAY_TASK_STATUS_UPDATE:
    case 'OVERLAY_TASK_STATUS_UPDATE':
      return updateStatus(tabId, (payload.status as string | undefined) ?? 'Working');

    case MSG.OVERLAY_CLICK_FEEDBACK:
    case 'OVERLAY_CLICK_FEEDBACK':
      return showClickFeedback(
        tabId,
        (payload.x as number | undefined) ?? 0,
        (payload.y as number | undefined) ?? 0,
      );

    case MSG.BROWSER_TASK_PAUSE_RESUME:
    case 'BROWSER_TASK_PAUSE_RESUME': {
      const overlay = getOverlay(tabId);
      const isPaused = overlay ? !overlay.isPaused : true;
      if (overlay) overlay.isPaused = isPaused;

      const stopPayload = { is_paused: isPaused, tabId };
      await sendToTab(tabId, {
        type: MSG.OVERLAY_TASK_STOP,
        payload: stopPayload,
      });
      broadcast('overlay', {
        type: MSG.OVERLAY_TASK_STOP,
        payload: stopPayload,
      });
      return { ok: true, isPaused };
    }

    default:
      return { ok: true, echoedType: msg.type, payload: msg.payload };
  }
}
