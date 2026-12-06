// Press action — dispatches realistic keydown, keypress, keyup for normal and special keys.

import { dispatchKeyEvent, resolveElement } from './utils';

export interface PressArgs {
  key: string;
  modifiers?: string[];
  selector?: string;
  frameIndex?: number;
}

export interface PressResult {
  ok: true;
  key: string;
}

const SPECIAL_KEYS: Record<string, { code: string; keyCode: number }> = {
  Enter: { code: 'Enter', keyCode: 13 },
  Tab: { code: 'Tab', keyCode: 9 },
  Escape: { code: 'Escape', keyCode: 27 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  Space: { code: 'Space', keyCode: 32 },
  ' ': { code: 'Space', keyCode: 32 },
};

// Add F1..F12
for (let i = 1; i <= 12; i++) {
  SPECIAL_KEYS[`F${i}`] = { code: `F${i}`, keyCode: 111 + i };
}

export async function press(args: PressArgs): Promise<PressResult> {
  const el = args.selector
    ? resolveElement({ selector: args.selector, frameIndex: args.frameIndex })
    : document.activeElement ?? document.body ?? document.documentElement;

  if (!el) {
    throw new Error('No target element found to receive key press');
  }

  const rawKey = args.key;
  const special = SPECIAL_KEYS[rawKey];
  const code = special?.code ?? (rawKey.length === 1 ? `Key${rawKey.toUpperCase()}` : rawKey);
  const keyCode = special?.keyCode ?? (rawKey.length === 1 ? rawKey.charCodeAt(0) : 0);

  const keyOpts = {
    key: rawKey === 'Space' ? ' ' : rawKey,
    code,
    keyCode,
    modifiers: args.modifiers ?? [],
  };

  dispatchKeyEvent(el, 'keydown', keyOpts);

  // Keypress is only fired for printable characters
  if (rawKey.length === 1 || rawKey === 'Space' || rawKey === 'Enter') {
    dispatchKeyEvent(el, 'keypress', keyOpts);
  }

  dispatchKeyEvent(el, 'keyup', keyOpts);

  return { ok: true, key: rawKey };
}
