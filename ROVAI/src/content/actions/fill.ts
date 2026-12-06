// Fill action — instantly sets input or textarea value and fires input + change events.

import { resolveElement, dispatchInputEvent } from './utils';

export interface FillArgs {
  selector?: string;
  value: string;
  frameIndex?: number;
}

export interface FillResult {
  ok: true;
}

export async function fill(args: FillArgs): Promise<FillResult> {
  const el = args.selector
    ? resolveElement({ selector: args.selector, frameIndex: args.frameIndex })
    : document.activeElement;

  if (!el) {
    throw new Error(`Fill target not found: ${args.selector ?? 'activeElement'}`);
  }

  if (typeof (el as HTMLElement).focus === 'function') {
    (el as HTMLElement).focus();
  }

  const value = args.value ?? '';
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.value = value;
  } else if ((el as HTMLElement).isContentEditable || el.getAttribute('contenteditable') === 'true') {
    el.textContent = value;
  } else {
    (el as unknown as { value: string }).value = value;
  }

  dispatchInputEvent(el, 'input', { inputType: 'insertReplacementText', data: value });
  el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

  return { ok: true };
}
