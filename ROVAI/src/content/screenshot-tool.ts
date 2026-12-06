// Screenshot region picker — overlays the page, lets the user draw a rect,
// sends the rect back to the SW via SCREENSHOT_REGION.

import { MSG } from '../shared/ipc/types';

const OVERLAY_ID = 'rovai-shot-overlay';

export function activateScreenshotTool(): () => void {
  // Tear down any prior overlay
  document.getElementById(OVERLAY_ID)?.remove();

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.setAttribute(
    'style',
    'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.4);' +
      'color:white;font:14px system-ui;cursor:crosshair;user-select:none;',
  );
  overlay.textContent = 'Click and drag to capture a region. Press Esc to cancel.';

  let startX = 0;
  let startY = 0;
  let rect: HTMLDivElement | null = null;

  const cleanup = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };

  overlay.addEventListener('mousedown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
    rect = document.createElement('div');
    rect.setAttribute(
      'style',
      'position:fixed;border:2px solid #FF4F01;background:rgba(255,79,1,0.16);pointer-events:none;',
    );
    rect.style.left = `${startX}px`;
    rect.style.top = `${startY}px`;
    rect.style.width = '0px';
    rect.style.height = '0px';
    overlay.appendChild(rect);
  });

  overlay.addEventListener('mousemove', (e) => {
    if (!rect) return;
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    rect.style.left = `${x}px`;
    rect.style.top = `${y}px`;
    rect.style.width = `${w}px`;
    rect.style.height = `${h}px`;
  });

  overlay.addEventListener('mouseup', (e) => {
    if (!rect) return;
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    const region = { x, y, width: w, height: h };
    try {
      chrome.runtime.sendMessage({
        type: MSG.SCREENSHOT_REGION,
        payload: { rect: region, frameIndex: 0 },
      });
    } catch {
      /* runtime may be unavailable */
    }
    cleanup();
  });

  document.addEventListener('keydown', onKey, true);
  document.documentElement.appendChild(overlay);

  return cleanup;
}
