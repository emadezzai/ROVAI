import { register } from './registry';
import { noTabError, type ToolContext } from './context';

export const FIND_ELEMENTS_SCHEMA = {
  description:
    'Find elements on the active page by visible text, ARIA role (+ optional accessible name), ' +
    'or CSS selector. Returns every match with a stable CSS selector, bounding rect, and whether ' +
    'it is interactive — use it to discover targets for browser_act.',
  input_schema: {
    type: 'object' as const,
    properties: {
      text: { type: 'string', description: 'Visible text to match (substring, case-insensitive).' },
      role: { type: 'string', description: 'ARIA role, e.g. "button", "link", "textbox".' },
      name: { type: 'string', description: 'Accessible name to narrow a role match.' },
      selector: { type: 'string', description: 'CSS selector to match directly.' },
      tabId: { type: 'number' },
      max_results: { type: 'number', default: 20 },
    },
  },
};

function findInPage(opts: { text?: string; role?: string; name?: string; selector?: string; limit: number }) {
  const { text, role, name, selector, limit } = opts;

  function cssPath(el: Element): string {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && parts.length < 5) {
      let part = node.tagName.toLowerCase();
      const parent: Element | null = node.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((c) => c.tagName === node!.tagName);
        if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      if (node.id) {
        parts[0] = `#${CSS.escape(node.id)}`;
        break;
      }
      node = parent;
    }
    return parts.join(' > ');
  }

  function isInteractive(el: Element): boolean {
    const tag = el.tagName.toUpperCase();
    if (['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'OPTION'].includes(tag)) return true;
    const r = el.getAttribute('role')?.toLowerCase();
    if (r && ['button', 'link', 'checkbox', 'radio', 'textbox', 'combobox', 'menuitem', 'tab', 'switch'].includes(r)) return true;
    if ((el as HTMLElement).isContentEditable) return true;
    const ti = el.getAttribute('tabindex');
    return ti !== null && ti !== '-1';
  }

  let candidates: Element[] = [];
  if (selector) {
    try {
      candidates = Array.from(document.querySelectorAll(selector));
    } catch {
      candidates = [];
    }
  } else if (role) {
    candidates = Array.from(document.querySelectorAll(`[role="${role}"]`));
    // include implicit roles for common tags
    const implicit: Record<string, string> = { button: 'button', link: 'a[href]', textbox: 'input,textarea', checkbox: 'input[type=checkbox]' };
    if (implicit[role]) {
      try {
        candidates = candidates.concat(Array.from(document.querySelectorAll(implicit[role])));
      } catch {
        /* ignore */
      }
    }
    if (name) {
      const lc = name.toLowerCase();
      candidates = candidates.filter((el) => {
        const label = (el.getAttribute('aria-label') || el.textContent || '').toLowerCase();
        return label.includes(lc);
      });
    }
  } else if (text) {
    const lc = text.toLowerCase();
    candidates = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (el.children.length > 0) {
        // prefer leaf-ish nodes whose own text matches
        const ownText = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent || '')
          .join('')
          .toLowerCase();
        if (ownText.includes(lc)) return true;
        return false;
      }
      return (el.textContent || '').toLowerCase().includes(lc);
    });
  }

  const seen = new Set<Element>();
  const out: unknown[] = [];
  for (const el of candidates) {
    if (seen.has(el)) continue;
    seen.add(el);
    const rect = el.getBoundingClientRect();
    out.push({
      tag: el.tagName.toLowerCase(),
      text: (el.textContent || '').trim().slice(0, 120),
      role: el.getAttribute('role') || undefined,
      ariaLabel: el.getAttribute('aria-label') || undefined,
      selector: cssPath(el),
      interactive: isInteractive(el),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      visible: rect.width > 0 && rect.height > 0,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function findElementsHandler(
  args: { tabId?: number; query?: string; role?: string; name?: string; selector?: string; text?: string; limit?: number; max_results?: number },
  ctx: ToolContext,
): Promise<unknown> {
  await ctx.updateStatus('Finding_elements');

  if (!args?.text && !args?.role && !args?.selector) {
    return { ok: false, error: 'Provide at least one of: text, role, selector' };
  }

  const tabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!tabId) return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found') };

  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return { ok: true, simulated: true, count: 0, elements: [] };
  }

  const limit = args?.max_results || 20;
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: findInPage,
      args: [{ text: args?.text, role: args?.role, name: args?.name, selector: args?.selector, limit }],
    });
    const elements = (res?.result as unknown[]) || [];
    return { ok: true, tabId, count: elements.length, elements };
  } catch (err) {
    ctx.log('warn', 'find_elements failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('find_elements', FIND_ELEMENTS_SCHEMA, findElementsHandler);
register('find_by_text', FIND_ELEMENTS_SCHEMA, findElementsHandler);
register('find_by_role', FIND_ELEMENTS_SCHEMA, findElementsHandler);
