import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cropImage, captureRegion, captureVisibleTab } from '../../src/background/capture/screenshot';

describe('12.T2 — Crop Image and Region Capture', () => {
  const dummyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('cropImage accepts dataUrl and rect dimensions', async () => {
    const rect = { x: 10, y: 10, width: 50, height: 50 };
    const cropped = await cropImage(dummyPng, rect);
    expect(cropped).toBeDefined();
    expect(typeof cropped).toBe('string');
    expect(cropped.startsWith('data:image/')).toBe(true);
  });

  it('captureRegion invokes captureVisibleTab and returns cropped dataUrl', async () => {
    (globalThis as any).chrome = {
      tabs: {
        get: vi.fn().mockResolvedValue({ id: 1, windowId: 10 }),
        captureVisibleTab: vi.fn().mockResolvedValue(dummyPng),
      },
    };

    const rect = { x: 0, y: 0, width: 100, height: 100 };
    const result = await captureRegion(1, rect, { format: 'png' });
    expect(result).toBeDefined();
    expect(result.startsWith('data:image/')).toBe(true);
  });

  it('captureVisibleTab uses cache for repeated calls within TTL', async () => {
    const captureSpy = vi.fn().mockResolvedValue(dummyPng);
    (globalThis as any).chrome = {
      tabs: {
        get: vi.fn().mockResolvedValue({ id: 99, windowId: 1 }),
        captureVisibleTab: captureSpy,
      },
    };

    const res1 = await captureVisibleTab(99);
    const res2 = await captureVisibleTab(99);
    expect(res1).toBe(res2);
    // Second call should be served from cache
    expect(captureSpy).toHaveBeenCalledTimes(1);
  });
});
