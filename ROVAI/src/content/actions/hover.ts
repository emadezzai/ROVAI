// Hover action — moves pointer over target element, triggering mouseenter/mouseover/mousemove.

import { resolveElement, getRect, dispatchMouseEvent } from './utils';

export interface HoverArgs {
  selector?: string;
  text?: string;
  role?: string;
  name?: string;
  frameIndex?: number;
  x?: number;
  y?: number;
}

export interface HoverResult {
  ok: true;
}

export async function hover(args: HoverArgs): Promise<HoverResult> {
  const el = resolveElement({
    selector: args.selector,
    text: args.text,
    role: args.role,
    name: args.name,
    frameIndex: args.frameIndex,
  });

  if (!el) {
    throw new Error(`Hover target not found: ${JSON.stringify({ selector: args.selector, text: args.text, role: args.role })}`);
  }

  const { center } = getRect(el);
  const targetX = args.x ?? center.x;
  const targetY = args.y ?? center.y;

  dispatchMouseEvent(el, 'mouseenter', { x: targetX, y: targetY });
  dispatchMouseEvent(el, 'mouseover', { x: targetX, y: targetY });
  dispatchMouseEvent(el, 'mousemove', { x: targetX, y: targetY });

  return { ok: true };
}
