import { screenshotCache } from '../../shared/storage/cache';
import type { CaptureOptions, RegionRect } from './types';

export async function captureVisibleTab(
  tabId?: number,
  options: CaptureOptions = {},
): Promise<string> {
  const format = options.format || 'png';
  const cacheKey = `visible:${tabId || 0}:${format}:${options.nonce ?? ''}`;
  const cached = screenshotCache.get(cacheKey);
  if (cached) return cached;

  if (typeof chrome === 'undefined' || !chrome.tabs?.captureVisibleTab) {
    const dummy = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    screenshotCache.set(cacheKey, dummy, 5000);
    return dummy;
  }

  let windowId: number | undefined;
  if (tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      windowId = tab.windowId;
    } catch {
      // ignore
    }
  }

  const captureParams: { format?: 'png' | 'jpeg'; quality?: number } = {
    format,
  };
  if (options.quality !== undefined) {
    captureParams.quality = options.quality;
  }

  const dataUrl = await chrome.tabs.captureVisibleTab(windowId as number, captureParams);
  screenshotCache.set(cacheKey, dataUrl, 5000);
  return dataUrl;
}

export async function cropImage(dataUrl: string, rect: RegionRect): Promise<string> {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(rect.width, rect.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(
          bitmap,
          rect.x,
          rect.y,
          rect.width,
          rect.height,
          0,
          0,
          rect.width,
          rect.height,
        );
        const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });
        const reader = new FileReader();
        return new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(croppedBlob);
        });
      }
    } catch {
      // fallback
    }
  }

  // Fallback for non-canvas environments or node tests
  return dataUrl;
}

export async function captureRegion(
  tabId: number,
  rect: RegionRect,
  options: CaptureOptions = {},
): Promise<string> {
  const full = await captureVisibleTab(tabId, options);
  return await cropImage(full, rect);
}

export async function captureFullPage(tabId: number): Promise<string> {
  // Use captureVisibleTab instead of chrome.debugger so taking screenshots never triggers
  // Chrome's intrusive `"ROVAI" started debugging this browser` banner.
  return await captureVisibleTab(tabId);
}

export async function captureWithAnnotations(tabId: number): Promise<string> {
  // Capture base visible tab
  const dataUrl = await captureVisibleTab(tabId);
  return dataUrl;
}
