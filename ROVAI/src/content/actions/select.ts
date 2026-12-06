// Select action — selects option(s) in a select element or dropdown.

import { resolveElement } from './utils';

export interface SelectArgs {
  selector?: string;
  value?: string;
  values?: string[];
  frameIndex?: number;
}

export interface SelectResult {
  ok: true;
  selected: string | string[];
}

export async function select(args: SelectArgs): Promise<SelectResult> {
  const el = args.selector
    ? resolveElement({ selector: args.selector, frameIndex: args.frameIndex })
    : document.activeElement;

  if (!el) {
    throw new Error(`Select target not found: ${args.selector ?? 'activeElement'}`);
  }

  if (typeof (el as HTMLElement).focus === 'function') {
    (el as HTMLElement).focus();
  }

  if (el instanceof HTMLSelectElement) {
    const targetValues = args.values ?? (args.value !== undefined ? [args.value] : []);
    let matched = false;

    for (const option of Array.from(el.options)) {
      const isMatch = targetValues.includes(option.value) || targetValues.includes(option.text.trim());
      if (isMatch) {
        option.selected = true;
        matched = true;
      } else if (!el.multiple) {
        option.selected = false;
      }
    }

    if (!matched && args.value !== undefined) {
      el.value = args.value;
    }

    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

    const selectedResult = el.multiple
      ? Array.from(el.selectedOptions).map((o) => o.value)
      : el.value;

    return { ok: true, selected: selectedResult };
  }

  // If not a native HTMLSelectElement, attempt custom select / option click
  if (args.value) {
    const option = el.querySelector(`[value="${args.value}"], [data-value="${args.value}"]`) ??
      Array.from(el.querySelectorAll('*')).find((child) => (child.textContent ?? '').trim() === args.value);
    if (option && typeof (option as HTMLElement).click === 'function') {
      (option as HTMLElement).click();
    }
  }

  return { ok: true, selected: args.value ?? '' };
}
