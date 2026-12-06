// Content events entry — installs the input barrier and listens for
// overlay/blocking commands from the SW.

import { installBarrier } from './barrier';
import {
  mountOverlay,
  unmountOverlay,
  updateOverlayStatus,
  updateOverlayPaused,
  showRipple,
} from './overlay-view';
import { MSG } from '../shared/ipc/types';

const barrier = installBarrier();

// This script runs in every frame (manifest all_frames). The barrier engages
// per-frame, while the overlay DOM only mounts in the top frame;
// inside iframes it would render a frame inside the iframe.
const isTopFrame = window === window.top;

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg.type !== 'string') return false;

  switch (msg.type) {
    case MSG.START_OVERLAY:
    case 'START_OVERLAY':
      barrier.handleMessage(msg);
      if (isTopFrame) mountOverlay(msg.payload);
      return false;

    case MSG.STOP_OVERLAY:
    case 'STOP_OVERLAY':
      barrier.handleMessage(msg);
      if (isTopFrame) unmountOverlay();
      return false;

    case MSG.START_BLOCKING:
    case 'START_BLOCKING':
    case MSG.STOP_BLOCKING:
    case 'STOP_BLOCKING':
      barrier.handleMessage(msg);
      return false;

    case MSG.OVERLAY_TASK_STATUS_UPDATE:
    case 'OVERLAY_TASK_STATUS_UPDATE':
      updateOverlayStatus(msg.payload?.status ?? 'Working');
      return false;

    case MSG.OVERLAY_TASK_STOP:
    case 'OVERLAY_TASK_STOP':
      updateOverlayPaused(Boolean(msg.payload?.is_paused));
      return false;

    case MSG.OVERLAY_CLICK_FEEDBACK:
    case 'OVERLAY_CLICK_FEEDBACK':
      if (
        isTopFrame &&
        typeof msg.payload?.x === 'number' &&
        typeof msg.payload?.y === 'number'
      ) {
        showRipple(msg.payload.x, msg.payload.y);
      }
      return false;

    default:
      return false;
  }
});

// Our injected DOM is wiped on every navigation, so on navigation the fresh
// content script asks the SW whether this tab still has an active overlay and re-mounts it.
chrome.runtime
  .sendMessage({ type: MSG.GET_OVERLAY_STATE })
  .then((res) => {
    const overlay = (res as { overlay?: { isPaused?: boolean; status?: string } | null })?.overlay;
    if (!overlay) return;
    barrier.handleMessage({
      type: MSG.START_OVERLAY,
      payload: { isPaused: overlay.isPaused },
    });
    if (isTopFrame) mountOverlay({ isPaused: overlay.isPaused, status: overlay.status });
  })
  .catch(() => { });
