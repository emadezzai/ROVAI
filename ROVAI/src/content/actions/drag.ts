// Drag action — simulates mouse drag and drop between coordinates or elements with interpolation steps.

import { resolveElement, getRect, dispatchMouseEvent } from './utils';

export interface DragPoint {
  selector?: string;
  x?: number;
  y?: number;
}

export interface DragArgs {
  from: DragPoint;
  to: DragPoint;
  frameIndex?: number;
  steps?: number;
}

export interface DragResult {
  ok: true;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

function resolvePoint(pt: DragPoint, frameIndex?: number): { el: Element | null; point: { x: number; y: number } } {
  if (pt.selector) {
    const el = resolveElement({ selector: pt.selector, frameIndex });
    if (el) {
      const { center } = getRect(el);
      return { el, point: { x: pt.x ?? center.x, y: pt.y ?? center.y } };
    }
  }
  return {
    el: null,
    point: { x: pt.x ?? 0, y: pt.y ?? 0 },
  };
}

export async function drag(args: DragArgs): Promise<DragResult> {
  const { el: fromEl, point: fromPt } = resolvePoint(args.from, args.frameIndex);
  const { el: toEl, point: toPt } = resolvePoint(args.to, args.frameIndex);

  const startTarget = fromEl ?? (typeof document.elementFromPoint === 'function' ? document.elementFromPoint(fromPt.x, fromPt.y) : null) ?? document.body;
  const endTarget = toEl ?? (typeof document.elementFromPoint === 'function' ? document.elementFromPoint(toPt.x, toPt.y) : null) ?? document.body;

  // 1. Mousedown at from
  dispatchMouseEvent(startTarget, 'mousedown', {
    x: fromPt.x,
    y: fromPt.y,
    button: 'left',
  });

  // Try dragstart if draggable
  try {
    const dragEvent = new Event('dragstart', { bubbles: true, cancelable: true });
    startTarget.dispatchEvent(dragEvent);
  } catch {
    /* ignore */
  }

  // 2. Mousemove in 5 steps toward to
  const steps = args.steps ?? 5;
  for (let i = 1; i <= steps; i++) {
    const curX = fromPt.x + ((toPt.x - fromPt.x) * i) / steps;
    const curY = fromPt.y + ((toPt.y - fromPt.y) * i) / steps;
    const currentTarget = (typeof document.elementFromPoint === 'function' ? document.elementFromPoint(curX, curY) : null) ?? startTarget;

    dispatchMouseEvent(currentTarget, 'mousemove', {
      x: curX,
      y: curY,
      button: 'left',
    });

    try {
      currentTarget.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    } catch {
      /* ignore */
    }
  }

  // 3. Drop event if supported
  try {
    endTarget.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    startTarget.dispatchEvent(new Event('dragend', { bubbles: true, cancelable: true }));
  } catch {
    /* ignore */
  }

  // 4. Mouseup at to
  dispatchMouseEvent(endTarget, 'mouseup', {
    x: toPt.x,
    y: toPt.y,
    button: 'left',
  });

  return {
    ok: true,
    from: fromPt,
    to: toPt,
  };
}
