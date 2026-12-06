// DOM Action utilities — element resolution, synthetic event dispatch,
// geometry computation, and interactivity detection.

import { resolveElement as baseResolveElement } from '../resolve-element';
import type { ResolveTarget } from '../resolve-element';

export type TargetDescriptor = string | (ResolveTarget & { selector?: string; text?: string; role?: string; name?: string; frameIndex?: number });

export interface MouseEventOptions extends Omit<MouseEventInit, 'button'> {
  x?: number;
  y?: number;
  button?: number | 'left' | 'middle' | 'right';
  clickCount?: number;
  modifiers?: string[];
}

export interface KeyEventOptions extends KeyboardEventInit {
  key?: string;
  code?: string;
  keyCode?: number;
  modifiers?: string[];
}

export interface InputEventOptions extends InputEventInit {
  inputType?: string;
  data?: string | null;
}

export interface RectResult {
  rect: DOMRect;
  center: { x: number; y: number };
}

/**
 * Resolves an element given a string selector or ResolveTarget descriptor.
 * Supports crossing into iframes if frameIndex is provided.
 */
export function resolveElement(target: TargetDescriptor, frameIndex?: number): Element | null {
  if (typeof target === 'string') {
    return baseResolveElement({ selector: target, frameIndex: frameIndex ?? 0 });
  }
  const resolvedFrame = target.frameIndex ?? frameIndex ?? 0;
  return baseResolveElement({ ...target, frameIndex: resolvedFrame });
}

/**
 * Calculates bounding rect and center coordinates of an element.
 */
export function getRect(el: Element): RectResult {
  const rect = el.getBoundingClientRect();
  const center = {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
  return { rect, center };
}

/**
 * Parses modifiers array into MouseEventInit / KeyboardEventInit modifier keys.
 */
function parseModifiers(modifiers?: string[]) {
  if (!modifiers || !Array.isArray(modifiers)) {
    return { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
  }
  return {
    altKey: modifiers.includes('Alt'),
    shiftKey: modifiers.includes('Shift'),
    ctrlKey: modifiers.includes('Control') || modifiers.includes('Ctrl'),
    metaKey: modifiers.includes('Meta') || modifiers.includes('Command'),
  };
}

/**
 * Converts button descriptor to standard button number.
 */
function normalizeButton(button?: number | 'left' | 'middle' | 'right'): number {
  if (typeof button === 'number') return button;
  switch (button) {
    case 'middle':
      return 1;
    case 'right':
      return 2;
    case 'left':
    default:
      return 0;
  }
}

/**
 * Dispatches a realistic synthetic MouseEvent.
 */
export function dispatchMouseEvent(
  el: Element,
  type: string,
  opts: MouseEventOptions = {},
): boolean {
  const { rect, center } = getRect(el);
  const x = opts.x ?? (rect.width > 0 ? center.x : 0);
  const y = opts.y ?? (rect.height > 0 ? center.y : 0);
  const modKeys = parseModifiers(opts.modifiers);
  const button = normalizeButton(opts.button);
  const detail = opts.clickCount ?? opts.detail ?? (type === 'dblclick' ? 2 : 1);

  const { button: _btn, modifiers: _mods, x: _x, y: _y, clickCount: _cc, view: customView, ...restOpts } = opts;

  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...(customView ? { view: customView } : {}),
    clientX: x,
    clientY: y,
    screenX: x,
    screenY: y,
    button,
    buttons: type === 'mouseup' ? 0 : button === 0 ? 1 : button === 2 ? 2 : 4,
    detail,
    ...modKeys,
    ...restOpts,
  });

  return el.dispatchEvent(event);
}

/**
 * Dispatches a realistic synthetic KeyboardEvent.
 */
export function dispatchKeyEvent(
  el: Element,
  type: string,
  opts: KeyEventOptions = {},
): boolean {
  const modKeys = parseModifiers(opts.modifiers);
  const key = opts.key ?? '';
  const code = opts.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key);
  const keyCode = opts.keyCode ?? (key.length === 1 ? key.charCodeAt(0) : 0);
  const { view: customView, ...restKeyOpts } = opts;

  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...(customView ? { view: customView } : {}),
    key,
    code,
    keyCode,
    which: keyCode,
    ...modKeys,
    ...restKeyOpts,
  });

  return el.dispatchEvent(event);
}

/**
 * Dispatches a realistic synthetic InputEvent.
 */
export function dispatchInputEvent(
  el: Element,
  type: string,
  opts: InputEventOptions = {},
): boolean {
  let event: Event;
  try {
    event = new InputEvent(type, {
      bubbles: opts.bubbles ?? true,
      cancelable: opts.cancelable ?? true,
      composed: opts.composed ?? true,
      inputType: opts.inputType ?? 'insertText',
      data: opts.data ?? null,
      ...opts,
    });
  } catch {
    // Fallback if InputEvent constructor not fully supported in jsdom
    event = new CustomEvent(type, {
      bubbles: opts.bubbles ?? true,
      cancelable: opts.cancelable ?? true,
      composed: opts.composed ?? true,
      detail: opts,
    });
    Object.assign(event, opts);
  }

  return el.dispatchEvent(event);
}

/**
 * Checks whether an element is interactive (button, input, link, contenteditable, tabindex, etc.)
 */
export function isInteractive(el: Element): boolean {
  if (!el || !(el instanceof Element)) return false;

  const tag = el.tagName.toUpperCase();
  if (['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'DETAILS', 'SUMMARY', 'OPTION'].includes(tag)) {
    return true;
  }

  const role = el.getAttribute('role')?.toLowerCase();
  const interactiveRoles = [
    'button', 'link', 'checkbox', 'radio', 'textbox', 'combobox',
    'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'switch',
    'searchbox', 'slider', 'spinbutton',
  ];
  if (role && interactiveRoles.includes(role)) {
    return true;
  }

  if ((el as HTMLElement).isContentEditable || el.getAttribute('contenteditable') === 'true' || el.getAttribute('contenteditable') === '') {
    return true;
  }

  const tabIndex = el.getAttribute('tabindex');
  if (tabIndex !== null && tabIndex !== '-1' && !isNaN(Number(tabIndex))) {
    return true;
  }

  if (typeof (el as HTMLElement).onclick === 'function' || el.hasAttribute('onclick')) {
    return true;
  }

  return false;
}
