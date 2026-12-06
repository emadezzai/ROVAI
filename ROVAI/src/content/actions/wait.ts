// Wait action — waits for a fixed duration or polls until a selector matches an element.

import { resolveElement } from './utils';

export interface WaitArgs {
  selector?: string;
  timeout?: number;
  frameIndex?: number;
  ms?: number;
  interval?: number;
}

export interface WaitResult {
  ok: true;
  found?: boolean;
  waited?: number;
}

const sleep = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration));

export async function wait(args: WaitArgs): Promise<WaitResult> {
  // If a raw duration (ms) is provided, simply sleep
  if (typeof args.ms === 'number') {
    await sleep(args.ms);
    return { ok: true, waited: args.ms };
  }

  // If selector is specified, poll until element exists and is visible or timeout
  if (args.selector) {
    const timeout = args.timeout ?? 5000;
    const interval = args.interval ?? 100;
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const el = resolveElement({ selector: args.selector, frameIndex: args.frameIndex });
      if (el) {
        // Verify element is not hidden via display:none or visibility:hidden
        if (typeof window.getComputedStyle === 'function') {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            return { ok: true, found: true, waited: Date.now() - startTime };
          }
        } else {
          return { ok: true, found: true, waited: Date.now() - startTime };
        }
      }
      await sleep(interval);
    }

    throw new Error(`Timeout after ${timeout}ms waiting for selector: ${args.selector}`);
  }

  // Default fallback: brief 100ms yield
  await sleep(100);
  return { ok: true, waited: 100 };
}
