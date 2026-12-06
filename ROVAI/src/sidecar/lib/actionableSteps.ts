// "Next steps" lists in an answer are things the user wants to *do*, so we turn
// them into buttons instead of leaving them as text to retype.
//
// Only lists introduced by a next-steps heading are marked — a list of facts or
// pricing rows must stay inert, so the trigger is deliberately narrow.

export const STEP_ATTR = 'data-step-action';

const NEXT_STEPS_RE =
  /(الخطوة|الخطوات)\s*(الجاية|الجايه|التالية|التاليه|القادمة|القادمه|المقترحة|المقترحه)|خطوات\s*(مقترحة|مقترحه|جاية|جايه)|ايه\s*الخطوة|إيه\s*الخطوة|next\s*steps?|what'?s\s*next|suggested\s*next|recommended\s*next/i;

const MAX_STEP_LENGTH = 300;

/** True when this line introduces a list of next steps. */
export function isNextStepsHeading(text: string): boolean {
  const clean = (text || '').trim();
  if (!clean || clean.length > 80) return false;
  return NEXT_STEPS_RE.test(clean);
}

function markList(list: Element): number {
  let marked = 0;
  for (const item of Array.from(list.children)) {
    if (item.tagName !== 'LI') continue;
    const text = (item.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_STEP_LENGTH) continue;
    item.setAttribute(STEP_ATTR, text);
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.classList.add('step-action');
    marked++;
  }
  return marked;
}

/**
 * Adds the actionable markers to the `<li>`s of any list that follows a
 * next-steps heading. Returns the HTML unchanged when there is none.
 */
export function markActionableSteps(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html;
  if (!NEXT_STEPS_RE.test(html)) return html;

  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html');
  } catch {
    return html;
  }
  const root = doc.getElementById('root');
  if (!root) return html;

  let marked = 0;
  for (const node of Array.from(root.children)) {
    if (!isNextStepsHeading(node.textContent || '')) continue;
    // The list is usually the next sibling; a heading may be followed by a
    // short lead-in paragraph first.
    let next = node.nextElementSibling;
    let hops = 0;
    while (next && hops < 2) {
      if (next.tagName === 'OL' || next.tagName === 'UL') {
        marked += markList(next);
        break;
      }
      if (next.tagName !== 'P') break;
      next = next.nextElementSibling;
      hops++;
    }
  }

  return marked > 0 ? root.innerHTML : html;
}

/** The step text for a clicked element, or null if it isn't an actionable step. */
export function stepTextFrom(target: EventTarget | null): string | null {
  if (!target || !(target instanceof Element)) return null;
  const el = target.closest(`[${STEP_ATTR}]`);
  const text = el?.getAttribute(STEP_ATTR)?.trim();
  return text || null;
}
