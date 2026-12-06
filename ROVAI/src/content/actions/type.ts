// Type action — types text into focused/targeted element char-by-char with full event cycle.

import { resolveElement, dispatchInputEvent, dispatchKeyEvent } from './utils';

export interface TypeArgs {
  selector?: string;
  text: string;
  submit?: boolean;
  frameIndex?: number;
  delay?: number;
  clearExisting?: boolean;
}

export interface TypeResult {
  ok: true;
  length: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function type(args: TypeArgs): Promise<TypeResult> {
  const el = args.selector
    ? resolveElement({ selector: args.selector, frameIndex: args.frameIndex })
    : document.activeElement;

  if (!el) {
    throw new Error(`Type target not found: ${args.selector ?? 'activeElement'}`);
  }

  // Focus the element
  if (typeof (el as HTMLElement).focus === 'function') {
    (el as HTMLElement).focus();
  }

  const isInputOrTextarea = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  const isContentEditable = (el as HTMLElement).isContentEditable || el.getAttribute('contenteditable') === 'true';

  // Clear existing content if requested or by default on target input
  if (args.clearExisting !== false) {
    if (isInputOrTextarea) {
      el.value = '';
    } else if (isContentEditable) {
      el.textContent = '';
    }
  }

  const text = args.text ?? '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    // beforeinput
    dispatchInputEvent(el, 'beforeinput', {
      inputType: 'insertText',
      data: char,
    });

    // Update DOM
    if (isInputOrTextarea) {
      el.value += char;
    } else if (isContentEditable) {
      el.textContent = (el.textContent ?? '') + char;
    }

    // input
    dispatchInputEvent(el, 'input', {
      inputType: 'insertText',
      data: char,
    });

    // keydown, keypress, keyup
    dispatchKeyEvent(el, 'keydown', { key: char });
    dispatchKeyEvent(el, 'keypress', { key: char });
    dispatchKeyEvent(el, 'keyup', { key: char });

    if (args.delay && args.delay > 0) {
      await sleep(args.delay);
    }
  }

  // Submit on Enter if requested
  if (args.submit) {
    dispatchKeyEvent(el, 'keydown', { key: 'Enter', code: 'Enter' });
    dispatchKeyEvent(el, 'keyup', { key: 'Enter', code: 'Enter' });

    if (isInputOrTextarea && el.form) {
      if (typeof el.form.requestSubmit === 'function') {
        el.form.requestSubmit();
      } else {
        el.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
    }
  }

  return { ok: true, length: text.length };
}
