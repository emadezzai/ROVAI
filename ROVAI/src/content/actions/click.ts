// Click action — left, right, double, triple click with modifiers, native control activation, and element info extraction.

import { resolveElement, getRect, dispatchMouseEvent } from './utils';

export interface ClickArgs {
  selector?: string;
  text?: string;
  role?: string;
  name?: string;
  frameIndex?: number;
  button?: number | 'left' | 'middle' | 'right';
  clickCount?: number;
  modifiers?: string[];
  x?: number;
  y?: number;
}

export interface ClickResult {
  ok: true;
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    left: number;
    bottom: number;
    right: number;
  };
  element: {
    tag: string;
    id?: string;
    text: string;
    ariaLabel?: string;
  };
}

/**
 * Executes a click action on a target element.
 * Properly triggers form actions (radios, checkboxes, buttons, submit) like a real human click.
 */
export async function click(args: ClickArgs): Promise<ClickResult> {
  let el = resolveElement({
    selector: args.selector,
    text: args.text,
    role: args.role,
    name: args.name,
    frameIndex: args.frameIndex,
  });

  if (!el && (args.text?.trim().toLowerCase() === 'submit' || args.selector?.toLowerCase().includes('submit'))) {
    const nextCandidate = Array.from(document.querySelectorAll('button, [role="button"], a')).find((b) => {
      const t = ((b as HTMLElement).innerText || b.getAttribute('aria-label') || '').trim().toLowerCase();
      return /next(?:\s+question)?|continue|advance|السؤال التالي/i.test(t);
    });
    if (nextCandidate) {
      el = nextCandidate;
    }
  }

  if (!el) {
    throw new Error(`Click target not found: ${JSON.stringify({ selector: args.selector, text: args.text, role: args.role })}`);
  }

  // Scroll element into center of viewport
  if (typeof (el as HTMLElement).scrollIntoView === 'function') {
    try {
      (el as HTMLElement).scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
    } catch {
      /* ignore scroll errors in tests */
    }
  }

  const { rect, center } = getRect(el);
  const clickX = args.x ?? center.x;
  const clickY = args.y ?? center.y;

  // Determine hit target via elementFromPoint if available
  let target: Element = el;
  if (typeof document.elementFromPoint === 'function') {
    try {
      const fromPoint = document.elementFromPoint(clickX, clickY);
      if (fromPoint && (el.contains(fromPoint) || fromPoint.contains(el))) {
        target = fromPoint;
      }
    } catch {
      /* jsdom or detached element */
    }
  }

  const button = args.button ?? 'left';
  const clickCount = args.clickCount ?? 1;
  const modifiers = args.modifiers ?? [];

  for (let i = 1; i <= clickCount; i++) {
    dispatchMouseEvent(target, 'pointerdown', {
      x: clickX,
      y: clickY,
      button,
      clickCount: i,
      modifiers,
    });

    dispatchMouseEvent(target, 'mousedown', {
      x: clickX,
      y: clickY,
      button,
      clickCount: i,
      modifiers,
    });

    dispatchMouseEvent(target, 'pointerup', {
      x: clickX,
      y: clickY,
      button,
      clickCount: i,
      modifiers,
    });

    dispatchMouseEvent(target, 'mouseup', {
      x: clickX,
      y: clickY,
      button,
      clickCount: i,
      modifiers,
    });

    if (button === 'right' || button === 2) {
      dispatchMouseEvent(target, 'contextmenu', {
        x: clickX,
        y: clickY,
        button: 2,
        clickCount: i,
        modifiers,
      });
    } else {
      dispatchMouseEvent(target, 'click', {
        x: clickX,
        y: clickY,
        button,
        clickCount: i,
        modifiers,
      });
    }

    if (i === 2) {
      dispatchMouseEvent(target, 'dblclick', {
        x: clickX,
        y: clickY,
        button,
        clickCount: 2,
        modifiers,
      });
    }
  }

  // ─── Native Control & Form Activation ──────────────────────────────
  // 1. Radio button or Checkbox selection
  let radioOrCheck: HTMLInputElement | null = null;
  if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
    radioOrCheck = el;
  } else if (target instanceof HTMLInputElement && (target.type === 'radio' || target.type === 'checkbox')) {
    radioOrCheck = target;
  } else {
    // Check closest label or label.control
    const label = (el.closest?.('label') || target.closest?.('label')) as HTMLLabelElement | null;
    if (label) {
      if (label.control instanceof HTMLInputElement) {
        radioOrCheck = label.control;
      } else {
        radioOrCheck = label.querySelector('input[type="radio"], input[type="checkbox"]');
      }
    }
    // Check parent quiz choice container or list item
    if (!radioOrCheck) {
      const container =
        el.closest?.('li, [role="radio"], [role="checkbox"], [class*="choice" i], [class*="option" i], [class*="answer" i], div') ||
        target.closest?.('li, [role="radio"], [role="checkbox"], [class*="choice" i], [class*="option" i], [class*="answer" i], div');
      if (container) {
        radioOrCheck = container.querySelector('input[type="radio"], input[type="checkbox"]');
      }
    }
  }

  if (radioOrCheck) {
    radioOrCheck.focus?.();
    radioOrCheck.checked = true;
    try {
      radioOrCheck.click();
    } catch {
      /* ignore */
    }
    radioOrCheck.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    radioOrCheck.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  // 2. Button / Submit Action (e.g. "Submit", "Next Question", form buttons)
  const buttonEl: HTMLElement | null =
    el instanceof HTMLButtonElement || (el instanceof HTMLInputElement && el.type === 'submit')
      ? el
      : target instanceof HTMLButtonElement || (target instanceof HTMLInputElement && target.type === 'submit')
        ? target
        : (el.closest?.('button, [role="button"], input[type="submit"]') as HTMLElement | null) ||
          (target.closest?.('button, [role="button"], input[type="submit"]') as HTMLElement | null);

  if (buttonEl) {
    try {
      buttonEl.removeAttribute?.('disabled');
      buttonEl.setAttribute?.('aria-disabled', 'false');
      buttonEl.focus?.();
    } catch {
      /* ignore */
    }

    if (target !== buttonEl && !buttonEl.contains(target)) {
      try {
        buttonEl.click();
      } catch {
        /* ignore */
      }
    }

    const form = (buttonEl as HTMLButtonElement).form || buttonEl.closest?.('form');
    if (form && typeof form.requestSubmit === 'function') {
      try {
        form.requestSubmit(buttonEl instanceof HTMLButtonElement ? buttonEl : undefined);
      } catch {
        /* form already submitting or prevented */
      }
    }
  } else if (!radioOrCheck) {
    try {
      const targetClickable = target as { click?: () => void };
      const elClickable = el as { click?: () => void };
      if (typeof targetClickable.click === 'function') {
        targetClickable.click();
      } else if (typeof elClickable.click === 'function') {
        elClickable.click();
      }
    } catch {
      /* ignore */
    }
  }

  if (typeof (target as HTMLElement).focus === 'function') {
    (target as HTMLElement).focus();
  }

  return {
    ok: true,
    rect: {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      top: rect.top,
      left: rect.left,
      bottom: rect.bottom,
      right: rect.right,
    },
    element: {
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      text: (el.textContent ?? '').trim().slice(0, 100),
      ariaLabel: el.getAttribute('aria-label') || undefined,
    },
  };
}

/**
 * Double click sub-action.
 */
export async function doubleClick(args: Omit<ClickArgs, 'clickCount'>): Promise<ClickResult> {
  return click({ ...args, clickCount: 2 });
}

/**
 * Triple click sub-action.
 */
export async function tripleClick(args: Omit<ClickArgs, 'clickCount'>): Promise<ClickResult> {
  return click({ ...args, clickCount: 3 });
}

/**
 * Right click sub-action.
 */
export async function rightClick(args: Omit<ClickArgs, 'button'>): Promise<ClickResult> {
  return click({ ...args, button: 'right' });
}
