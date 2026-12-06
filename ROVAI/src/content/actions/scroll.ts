// Scroll action — scrollBy, scrollTo, and scrollToElement.

import { resolveElement } from './utils';

export interface ScrollByArgs {
  delta?: { x?: number; y?: number };
}

export interface ScrollToArgs {
  x?: number;
  y?: number;
}

export interface ScrollToElementArgs {
  selector: string;
  frameIndex?: number;
  behavior?: ScrollBehavior;
  block?: ScrollLogicalPosition;
}

export interface ScrollArgs {
  delta?: { x?: number; y?: number };
  x?: number;
  y?: number;
  selector?: string;
  frameIndex?: number;
  behavior?: ScrollBehavior;
  block?: ScrollLogicalPosition;
}

export interface ScrollResult {
  ok: true;
  scrollX: number;
  scrollY: number;
}

export async function scrollBy(args: ScrollByArgs): Promise<ScrollResult> {
  const dx = args.delta?.x ?? 0;
  const dy = args.delta?.y ?? 0;
  try {
    if (typeof window.scrollBy === 'function') {
      window.scrollBy(dx, dy);
    }
  } catch {
    // jsdom does not implement window.scrollBy
  }
  return {
    ok: true,
    scrollX: window.scrollX ?? 0,
    scrollY: window.scrollY ?? 0,
  };
}

export async function scrollTo(args: ScrollToArgs): Promise<ScrollResult> {
  const x = args.x ?? 0;
  const y = args.y ?? 0;
  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(x, y);
    }
  } catch {
    // jsdom does not implement window.scrollTo
  }
  return {
    ok: true,
    scrollX: window.scrollX ?? 0,
    scrollY: window.scrollY ?? 0,
  };
}

export async function scrollToElement(args: ScrollToElementArgs): Promise<ScrollResult> {
  const el = resolveElement({ selector: args.selector, frameIndex: args.frameIndex });
  if (!el) {
    throw new Error(`Scroll target element not found: ${args.selector}`);
  }

  if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({
      behavior: args.behavior ?? 'smooth',
      block: args.block ?? 'center',
    });
  }

  return {
    ok: true,
    scrollX: window.scrollX ?? 0,
    scrollY: window.scrollY ?? 0,
  };
}

export async function scroll(args: ScrollArgs): Promise<ScrollResult> {
  if (args.selector) {
    return scrollToElement({
      selector: args.selector,
      frameIndex: args.frameIndex,
      behavior: args.behavior,
      block: args.block,
    });
  }
  if (args.delta) {
    return scrollBy({ delta: args.delta });
  }
  return scrollTo({ x: args.x, y: args.y });
}
