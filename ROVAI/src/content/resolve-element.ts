// Element resolver — finds DOM elements by selector / text / role+name.
// Supports crossing into iframes by frameIndex.

export interface ResolveTarget {
  selector?: string;
  text?: string;
  role?: string;
  name?: string;
  frameIndex?: number;
}

function docForFrame(frameIndex: number): Document {
  if (frameIndex === 0) return document;
  const iframes = document.querySelectorAll('iframe');
  const iframe = iframes[frameIndex - 1] as HTMLIFrameElement | undefined;
  if (!iframe) return document;
  let doc: Document | null = null;
  try {
    doc = iframe.contentDocument ?? null;
  } catch {
    /* cross-origin */
  }
  return doc ?? document;
}

function isExtensionElement(el: Element): boolean {
  const id = el.id || '';
  const cls = typeof el.className === 'string' ? el.className : '';
  return (
    id.startsWith('cc-') ||
    id.startsWith('rovai') ||
    cls.includes('cc-') ||
    cls.includes('rovai')
  );
}

function findByText(root: Element, text: string): Element | null {
  const lower = text.toLowerCase();
  const all = root.querySelectorAll('*');
  for (const el of Array.from(all)) {
    if (isExtensionElement(el)) continue;
    const t = (el.textContent ?? '').trim().toLowerCase();
    if (t === lower || (t.length > 0 && t.includes(lower))) {
      // pick the deepest match (fewest children with matching text)
      const exact = el.children.length === 0 || (el.textContent ?? '').trim().toLowerCase() === lower;
      if (exact) return el;
    }
  }
  // fall back: first element containing the text
  for (const el of Array.from(all)) {
    if (isExtensionElement(el)) continue;
    if ((el.textContent ?? '').toLowerCase().includes(lower)) return el;
  }
  return null;
}

export function resolveElement(target: ResolveTarget): Element | null {
  const doc = docForFrame(target.frameIndex ?? 0);
  if (target.selector) {
    try {
      return doc.querySelector(target.selector);
    } catch {
      return null;
    }
  }
  if (target.text) {
    return findByText(doc.body ?? doc.documentElement, target.text);
  }
  if (target.role && target.name) {
    try {
      const sel = `[role="${target.role}"][aria-label*="${target.name}"]`;
      const exact = doc.querySelector(sel);
      if (exact) return exact;
    } catch {
      /* fall through */
    }
    // contains-search by name attribute + aria-label
    const all = doc.querySelectorAll(`[role="${target.role}"]`);
    for (const el of Array.from(all)) {
      const label = el.getAttribute('aria-label') ?? '';
      if (label.toLowerCase().includes(target.name.toLowerCase())) return el;
    }
  }
  return null;
}
