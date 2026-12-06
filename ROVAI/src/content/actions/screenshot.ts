// Screenshot action — captures region via direct rect/selector or activates interactive screenshot tool.

import { activateScreenshotTool } from '../screenshot-tool';
import { resolveElement, getRect } from './utils';
import { MSG } from '../../shared/ipc/types';

export interface ScreenshotArgs {
  selector?: string;
  rect?: { x: number; y: number; width: number; height: number };
  frameIndex?: number;
}

export interface ScreenshotResult {
  ok: true;
  toolActivated?: boolean;
  rect?: { x: number; y: number; width: number; height: number };
  dataUrl?: string;
}

export async function screenshot(args: ScreenshotArgs = {}): Promise<ScreenshotResult> {
  let targetRect = args.rect;

  if (!targetRect && args.selector) {
    const el = resolveElement({ selector: args.selector, frameIndex: args.frameIndex });
    if (el) {
      const { rect } = getRect(el);
      targetRect = {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      };
    }
  }

  if (targetRect) {
    try {
      const response = await new Promise<unknown>((resolve) => {
        chrome.runtime.sendMessage(
          {
            type: MSG.SCREENSHOT_REGION,
            payload: { rect: targetRect, frameIndex: args.frameIndex ?? 0 },
          },
          (res) => resolve(res),
        );
      });
      const dataUrl = (response as { dataUrl?: string })?.dataUrl;
      return { ok: true, rect: targetRect, dataUrl };
    } catch {
      return { ok: true, rect: targetRect };
    }
  }

  // Fall back to interactive capture tool
  activateScreenshotTool();
  return { ok: true, toolActivated: true };
}
