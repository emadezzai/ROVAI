/**
 * Debugger-free DOM snapshot & interaction engine using chrome.scripting.executeScript.
 *
 * Avoids chrome.debugger.attach() for ordinary page_snapshot and browser_act calls,
 * which eliminates Chrome's intrusive `"ROVAI" started debugging this browser` infobar
 * while still supporting [ref=eN] refs, React/Vue controlled inputs, and barrier.ts
 * (synthetic events pass right through the input barrier).
 */

export interface DomSnapshotResult {
  ok: boolean;
  text: string;
  actionable: number;
  url: string;
  title: string;
  error?: string;
}

export async function captureDomSnapshot(tabId: number): Promise<DomSnapshotResult> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return { ok: false, text: '', actionable: 0, url: '', title: '', error: 'chrome.scripting unavailable' };
  }
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const INTERACTIVE_SEL = [
          'a[href]',
          'button',
          'input:not([type="hidden"])',
          'textarea',
          'select',
          '[role="button"]',
          '[role="link"]',
          '[role="textbox"]',
          '[role="searchbox"]',
          '[role="combobox"]',
          '[role="radio"]',
          '[role="checkbox"]',
          '[role="switch"]',
          '[role="option"]',
          '[role="tab"]',
          '[role="menuitem"]',
          '[contenteditable="true"]',
        ].join(',');

        const isVisible = (el: Element): boolean => {
          const h = el as HTMLElement;
          if (h.hidden || h.getAttribute('aria-hidden') === 'true') return false;
          const style = window.getComputedStyle(h);
          if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
            return false;
          }
          const rect = h.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };

        const roleOf = (el: Element): string => {
          const explicit = el.getAttribute('role');
          if (explicit) return explicit;
          const tag = el.tagName.toLowerCase();
          if (tag === 'a') return 'link';
          if (tag === 'button') return 'button';
          if (tag === 'textarea') return 'textbox';
          if (tag === 'select') return 'combobox';
          if (tag === 'input') {
            const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
            if (type === 'search') return 'searchbox';
            if (type === 'radio') return 'radio';
            if (type === 'checkbox') return 'checkbox';
            if (type === 'submit' || type === 'button' || type === 'reset') return 'button';
            return 'textbox';
          }
          if (/^h[1-6]$/.test(tag)) return `heading`;
          return tag;
        };

        const labelOf = (el: Element): string => {
          const h = el as HTMLElement;
          const aria = h.getAttribute('aria-label')?.trim();
          if (aria) return aria;
          const labelledBy = h.getAttribute('aria-labelledby');
          if (labelledBy) {
            const txt = labelledBy
              .split(/\s+/)
              .map((id) => document.getElementById(id)?.innerText?.trim() || '')
              .filter(Boolean)
              .join(' ');
            if (txt) return txt;
          }
          if (h instanceof HTMLInputElement || h instanceof HTMLTextAreaElement) {
            if (h.labels && h.labels.length > 0) {
              const lbl = h.labels[0].innerText?.trim();
              if (lbl) return lbl;
            }
            if (h.placeholder?.trim()) return h.placeholder.trim();
            if (h.value?.trim() && (h.type === 'submit' || h.type === 'button')) return h.value.trim();
          }
          const title = h.getAttribute('title')?.trim();
          const alt = (h.getAttribute('alt') || h.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
          const text = (h.innerText || h.textContent || '').replace(/\s+/g, ' ').trim();
          return (text || alt || title || '').slice(0, 120);
        };

        // Clear stale refs before re-stamping
        document.querySelectorAll('[data-rovai-ref]').forEach((n) => n.removeAttribute('data-rovai-ref'));

        const lines: string[] = [];
        lines.push(`Page: ${document.title || '(untitled)'} (${window.location.href})`);

        // Headings for page structure
        const headings = Array.from(document.querySelectorAll('h1, h2, h3')).filter(isVisible).slice(0, 20);
        for (const hd of headings) {
          const t = (hd as HTMLElement).innerText?.replace(/\s+/g, ' ').trim();
          if (t) lines.push(`- heading "${t.slice(0, 120)}"`);
        }

        // Actionable elements with stable [ref=eN]
        const seen = new Set<Element>();
        const candidates = Array.from(document.querySelectorAll(INTERACTIVE_SEL));
        let refNum = 0;
        for (const el of candidates) {
          if (seen.has(el) || !isVisible(el)) continue;
          seen.add(el);
          // Skip ROVAI's own overlay elements
          if (el.id?.startsWith('cc-overlay') || el.id?.startsWith('rovai-')) continue;
          const role = roleOf(el);
          const name = labelOf(el);
          const val =
            el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
              ? el.value
              : '';
          if (!name && !val && role !== 'textbox' && role !== 'searchbox') continue;
          refNum += 1;
          const ref = `e${refNum}`;
          el.setAttribute('data-rovai-ref', ref);
          const extra: string[] = [];
          if (val && role !== 'button') extra.push(`value="${val.slice(0, 60)}"`);
          if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') && el.checked) {
            extra.push('checked');
          }
          const suffix = extra.length ? ` (${extra.join(', ')})` : '';
          lines.push(`- ${role} "${name}" [ref=${ref}]${suffix}`);
          if (refNum >= 250) break;
        }

        return {
          ok: true,
          text: lines.join('\n'),
          actionable: refNum,
          url: window.location.href,
          title: document.title || '',
        };
      },
    });
    const out = res?.result as DomSnapshotResult | undefined;
    if (out && out.ok) return out;
    return { ok: false, text: '', actionable: 0, url: '', title: '', error: 'Empty DOM snapshot result' };
  } catch (err) {
    return {
      ok: false,
      text: '',
      actionable: 0,
      url: '',
      title: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface DomActionTarget {
  ref?: string;
  selector?: string;
  text?: string;
  name?: string;
  role?: string;
  placeholder?: string;
  label?: string;
}

export interface DomActionArgs {
  target?: DomActionTarget | string;
  selector?: string;
  text?: string;
  value?: string;
  key?: string;
  submit?: boolean;
  clearExisting?: boolean;
  delta?: { x?: number; y?: number };
  x?: number;
  y?: number;
}

export interface DomActionResult {
  ok: boolean;
  action?: string;
  at?: { x: number; y: number };
  error?: string;
  [k: string]: unknown;
}

export async function runDomAction(
  tabId: number,
  action: string,
  args: DomActionArgs,
  frameId?: number,
): Promise<DomActionResult | null> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return null;
  // Let drag fall back to CDP for accurate pointer interpolation
  if (action === 'drag') return null;

  try {
    const targetObj: DomActionTarget =
      typeof args?.target === 'object' && args.target !== null
        ? args.target
        : typeof args?.target === 'string'
          ? { text: args.target }
          : args?.selector
            ? { selector: args.selector }
            : {};

    const execTarget: chrome.scripting.InjectionTarget =
      frameId != null && frameId > 0 ? { tabId, frameIds: [frameId] } : { tabId };

    const [res] = await chrome.scripting.executeScript({
      target: execTarget,
      args: [action, targetObj, args?.text ?? args?.value ?? '', args?.key ?? '', Boolean(args?.submit), args?.clearExisting !== false, args?.delta ?? null, args?.x ?? null, args?.y ?? null],
      func: (
        act: string,
        tgt: DomActionTarget,
        textVal: string,
        keyVal: string,
        submit: boolean,
        clearExisting: boolean,
        delta: { x?: number; y?: number } | null,
        coordX: number | null,
        coordY: number | null,
      ): DomActionResult => {
        const isVisible = (el: Element): boolean => {
          const h = el as HTMLElement;
          if (h.hidden || h.getAttribute('aria-hidden') === 'true') return false;
          const st = window.getComputedStyle(h);
          if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
          const r = h.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };

        const resolveEl = (): HTMLElement | null => {
          if (tgt.ref) {
            const byRef = document.querySelector(`[data-rovai-ref="${CSS.escape(tgt.ref)}"]`) as HTMLElement | null;
            if (byRef) return byRef;
          }
          if (tgt.selector) {
            try {
              const bySel = document.querySelector(tgt.selector) as HTMLElement | null;
              if (bySel) return bySel;
            } catch {
              /* invalid selector */
            }
          }
          const needle = (tgt.text || tgt.name || tgt.label || tgt.placeholder || '').trim().toLowerCase();
          if (needle) {
            const interactive = Array.from(
              document.querySelectorAll(
                'button, a, input, textarea, select, [role="button"], [role="link"], [role="textbox"], [role="searchbox"], [role="combobox"], [role="radio"], [role="checkbox"], [role="option"], [role="tab"], [role="menuitem"], [contenteditable="true"], label',
              ),
            ).filter(isVisible) as HTMLElement[];

            const matchScore = (el: HTMLElement): number => {
              if (el.id?.startsWith('cc-overlay') || el.id?.startsWith('rovai-')) return 0;
              const imgAlt = (el.getAttribute('alt') || el.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
              const candidates = [
                el.innerText?.replace(/\s+/g, ' ').trim(),
                el.getAttribute('aria-label')?.trim(),
                (el as HTMLInputElement).placeholder?.trim(),
                el.getAttribute('title')?.trim(),
                imgAlt,
              ]
                .filter(Boolean)
                .map((s) => s!.toLowerCase());
              for (const c of candidates) {
                if (c === needle) return 3;
                if (c.startsWith(needle)) return 2;
                if (c.includes(needle)) return 1;
              }
              return 0;
            };

            let best: HTMLElement | null = null;
            let bestScore = 0;
            for (const el of interactive) {
              const sc = matchScore(el);
              if (sc > bestScore) {
                bestScore = sc;
                best = el;
              }
            }
            if (best) return best;

            // Broader match: images with matching alt/src or clickable divs/spans
            const imgs = Array.from(document.querySelectorAll('img')).filter(isVisible);
            for (const img of imgs) {
              const alt = (img.getAttribute('alt') || '').trim().toLowerCase();
              if (alt && (alt === needle || alt.includes(needle))) {
                return (img.closest('a, button, [role="button"]') as HTMLElement | null) || img;
              }
            }

            // Broader text fallback on clickable divs/spans
            const broader = Array.from(document.querySelectorAll('span, div, p, li')).filter(isVisible) as HTMLElement[];
            for (const el of broader) {
              if (el.id?.startsWith('cc-overlay') || el.id?.startsWith('rovai-')) continue;
              const t = el.innerText?.replace(/\s+/g, ' ').trim().toLowerCase();
              if (t === needle) return el;
            }
          }
          return null;
        };

        if (act === 'scroll' || act === 'scroll_by') {
          const dy = delta?.y ?? coordY ?? 500;
          const dx = delta?.x ?? coordX ?? 0;
          window.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
          return { ok: true, action: 'scroll', by: { dx, dy } };
        }

        if (act === 'scroll_to') {
          window.scrollTo({ left: coordX ?? 0, top: coordY ?? 0, behavior: 'smooth' });
          return { ok: true, action: 'scroll_to', to: { x: coordX ?? 0, y: coordY ?? 0 } };
        }

        if (act === 'press') {
          const key = keyVal || textVal || 'Enter';
          const targetEl = (document.activeElement as HTMLElement | null) || document.body;
          const opts: KeyboardEventInit = { key, code: key === 'Enter' ? 'Enter' : key, bubbles: true, cancelable: true, composed: true };
          targetEl.dispatchEvent(new KeyboardEvent('keydown', opts));
          targetEl.dispatchEvent(new KeyboardEvent('keypress', opts));
          targetEl.dispatchEvent(new KeyboardEvent('keyup', opts));
          if (key === 'Enter') {
            const form = targetEl.closest('form');
            if (form && typeof form.requestSubmit === 'function') {
              try { form.requestSubmit(); } catch { /* ignore */ }
            }
          }
          return { ok: true, action: 'press', key };
        }

        if (act === 'hover') {
          const el = resolveEl();
          if (!el) return { ok: false, error: 'Element not found for hover' };
          const r = el.getBoundingClientRect();
          const x = Math.round(r.left + r.width / 2);
          const y = Math.round(r.top + r.height / 2);
          ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove'].forEach((ev) => {
            el.dispatchEvent(new MouseEvent(ev, { bubbles: true, clientX: x, clientY: y }));
          });
          return { ok: true, action: 'hover', at: { x, y }, element: { tag: el.tagName } };
        }

        if (act === 'click' || act === 'double_click' || act === 'right_click') {
          const el = resolveEl();
          if (!el) return { ok: false, error: `Element not found: ${JSON.stringify(tgt)}` };
          try { el.scrollIntoView({ behavior: 'instant', block: 'center' }); } catch { /* ignore */ }
          const r = el.getBoundingClientRect();
          const x = Math.round(r.left + r.width / 2);
          const y = Math.round(r.top + r.height / 2);
          if (act === 'double_click') {
            el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
          } else if (act === 'right_click') {
            el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
          } else {
            ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((ev) => {
              el.dispatchEvent(new MouseEvent(ev, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y }));
            });
            el.click();
          }
          return { ok: true, action: act, at: { x, y }, element: { tag: el.tagName } };
        }

        if (act === 'type' || act === 'fill') {
          const el =
            resolveEl() ||
            (document.activeElement instanceof HTMLInputElement ||
            document.activeElement instanceof HTMLTextAreaElement ||
            (document.activeElement as HTMLElement | null)?.isContentEditable
              ? (document.activeElement as HTMLElement)
              : null);
          if (!el) return { ok: false, error: `Input not found: ${JSON.stringify(tgt)}` };
          try { el.scrollIntoView({ behavior: 'instant', block: 'center' }); } catch { /* ignore */ }
          el.focus();

          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
            const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            const nextVal = clearExisting ? textVal : `${el.value}${textVal}`;
            if (setter) setter.call(el, nextVal);
            else el.value = nextVal;
            el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
          } else if (el.isContentEditable) {
            el.textContent = clearExisting ? textVal : `${el.textContent || ''}${textVal}`;
            el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          } else {
            return { ok: false, error: `Resolved element <${el.tagName}> is not editable` };
          }

          if (submit) {
            const opts: KeyboardEventInit = { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true };
            el.dispatchEvent(new KeyboardEvent('keydown', opts));
            el.dispatchEvent(new KeyboardEvent('keypress', opts));
            el.dispatchEvent(new KeyboardEvent('keyup', opts));
            const form = el.closest('form');
            if (form && typeof form.requestSubmit === 'function') {
              try { form.requestSubmit(); } catch { /* ignore */ }
            }
          }
          const r = el.getBoundingClientRect();
          return {
            ok: true,
            action: 'type',
            value: textVal,
            submitted: submit,
            at: { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) },
          };
        }

        if (act === 'select') {
          const el = resolveEl();
          if (!el || !(el instanceof HTMLSelectElement)) {
            return { ok: false, error: 'Native select element not found' };
          }
          const needle = textVal.trim().toLowerCase();
          const opt = Array.from(el.options).find(
            (o) => o.text.trim().toLowerCase() === needle || o.value.trim().toLowerCase() === needle || o.text.trim().toLowerCase().includes(needle),
          );
          if (!opt) return { ok: false, error: `Option "${textVal}" not found` };
          el.value = opt.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, action: 'select', value: opt.value, matchedOption: opt.text, changed: true };
        }

        return { ok: false, error: `Unsupported DOM action: ${act}` };
      },
    });
    return (res?.result as DomActionResult | undefined) ?? null;
  } catch {
    return null;
  }
}
