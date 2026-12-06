const SENSITIVE_AUTOCOMPLETE_RE = /^cc-/i;
const SENSITIVE_TYPES = new Set(['password', 'hidden']);

/**
 * Privacy gate evaluated inside content/DOM context BEFORE reading or emitting any
 * event payload. Any sensitive element or iframe contenteditable is skipped cleanly.
 */
export function isSensitiveElement(el: Element | null, inIframe = false): boolean {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName?.toUpperCase() ?? '';
  if (tag === 'INPUT') {
    const inp = el as HTMLInputElement;
    const type = (inp.getAttribute('type') || inp.type || 'text').toLowerCase();
    if (SENSITIVE_TYPES.has(type)) return true;
    const ac = (inp.getAttribute('autocomplete') || '').trim();
    if (SENSITIVE_AUTOCOMPLETE_RE.test(ac)) return true;
  }
  if (tag === 'TEXTAREA' || tag === 'SELECT') {
    const ac = (el.getAttribute('autocomplete') || '').trim();
    if (SENSITIVE_AUTOCOMPLETE_RE.test(ac)) return true;
  }
  const ce = (el as HTMLElement).isContentEditable || el.getAttribute?.('contenteditable') === 'true';
  if (ce && inIframe) return true;
  return false;
}

function escapeAttr(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeId(id: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return `#${CSS.escape(id)}`;
  }
  return `#${id.replace(/([^a-zA-Z0-9_-])/g, '\\$1')}`;
}

/**
 * Build a deterministic, resilient CSS selector:
 * `[data-testid]` -> `[aria-label]` -> `#id` -> short tag+nth CSS path.
 */
export function buildSelector(el: Element): string {
  const testId = el.getAttribute('data-testid');
  if (testId) return `[data-testid="${escapeAttr(testId)}"]`;

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return `${el.tagName.toLowerCase()}[aria-label="${escapeAttr(ariaLabel)}"]`;

  const id = el.getAttribute('id');
  if (id) return escapeId(id);

  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.nodeType === 1 && cur.tagName.toUpperCase() !== 'BODY' && parts.length < 4) {
    const tag = cur.tagName.toLowerCase();
    const curId = cur.getAttribute('id');
    if (curId && parts.length > 0) {
      parts.unshift(escapeId(curId));
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
      if (siblings.length > 1) {
        const idx = siblings.indexOf(cur) + 1;
        parts.unshift(`${tag}:nth-of-type(${idx})`);
      } else {
        parts.unshift(tag);
      }
    } else {
      parts.unshift(tag);
    }
    cur = parent;
  }
  return parts.join(' > ') || el.tagName.toLowerCase();
}

export function describeElement(el: Element): string {
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria.slice(0, 80);
  const name = el.getAttribute('name')?.trim();
  if (name) return name.slice(0, 80);
  const placeholder = el.getAttribute('placeholder')?.trim();
  if (placeholder) return placeholder.slice(0, 80);
  const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
  return text.slice(0, 80) || el.tagName.toLowerCase();
}
