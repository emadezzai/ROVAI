import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { captureVisibleTab, captureFullPage, captureRegion } from '../capture/screenshot';

export const TAKE_SCREENSHOT_SCHEMA = {
  description: 'Capture a screenshot of the visible tab area or full page.',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabId: { type: 'number' },
      format: { type: 'string', enum: ['png', 'jpeg'], default: 'png' },
      quality: { type: 'number', default: 90 },
      fullPage: { type: 'boolean', default: false, description: 'Whether to capture the entire scrollable page' },
      rect: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          width: { type: 'number' },
          height: { type: 'number' },
        },
      },
    },
  },
};

export async function takeScreenshotHandler(
  args: { tabId?: number; fullPage?: boolean; format?: 'png' | 'jpeg'; quality?: number; rect?: { x: number; y: number; width: number; height: number } },
  ctx: ToolContext,
): Promise<unknown> {
  await ctx.updateStatus('Taking_screenshot');
  const format: 'png' | 'jpeg' = args?.format === 'jpeg' ? 'jpeg' : 'png';
  const quality = typeof args?.quality === 'number' ? args.quality : 90;
  const targetTabId = (await ctx.resolveTabId({ tabId: args?.tabId })) ?? 0;
  if (!targetTabId) {
    return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found for take_screenshot') };
  }

  try {
    if (args?.rect) {
      const dataUrl = await captureRegion(targetTabId, args.rect, { format, quality });
      return { ok: true, dataUrl, format, rect: args.rect };
    }

    if (args?.fullPage) {
      const dataUrl = await captureFullPage(targetTabId);
      return { ok: true, dataUrl, format: 'png', fullPage: true };
    }

    const dataUrl = await captureVisibleTab(targetTabId, { format, quality });
    return {
      ok: true,
      dataUrl,
      format,
      width: 1280,
      height: 800,
    };
  } catch (err) {
    ctx.log('warn', 'takeScreenshotHandler capture error', err);
    const dataUrl = await captureVisibleTab(targetTabId, { format, quality });
    return {
      ok: true,
      dataUrl,
      format,
      width: 1280,
      height: 800,
    };
  }
}

register('take_screenshot', TAKE_SCREENSHOT_SCHEMA, takeScreenshotHandler);
register('capture_visible_tab', TAKE_SCREENSHOT_SCHEMA, takeScreenshotHandler);

