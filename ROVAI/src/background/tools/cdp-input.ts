// Trusted browser input via the Chrome DevTools Protocol (chrome.debugger).
//
// Real `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent` /
// `Input.insertText` events are `isTrusted: true`, so React (and every other framework)
// updates its state exactly as it would for a human. Synthetic content-script events
// (`new MouseEvent`, `el.value = ...`) do not — which is why page changes never used to
// persist.

import { getOrCreateCDPSession, type CDPSession } from '../capture/debugger';

export interface ResolveTarget {
  /** Element ref minted by page_snapshot (e.g. "e7") — resolved via the AX tree. */
  ref?: string;
  selector?: string;
  text?: string;
  role?: string;
  name?: string;
}

export interface ResolvedBox {
  found: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  tag?: string;
  editable?: boolean;
  reason?: string;
}

const settle = (ms = 180): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function evaluate<T = unknown>(session: CDPSession, expression: string): Promise<T> {
  const res = await session.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res?.exceptionDetails) {
    throw new Error((res.exceptionDetails as { text?: string }).text || 'Runtime.evaluate failed');
  }
  return res?.result?.value as T;
}

// Runs in the page. Finds an element by selector, visible text, or role[+name],
// scrolls it into view, and returns its viewport-centre coordinates in CSS pixels
// (which is exactly what Input.dispatchMouseEvent expects).
const RESOLVE_FN = `(function(sel, txt, role, name){
  function score(el){
    var r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return -1;
    var s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || s.pointerEvents === 'none') return -1;
    return r.width * r.height;
  }
  // A <label> (or a text node next to a field) is usually not the thing to act on —
  // redirect to the form control it labels.
  function toControl(el){
    if (!el) return el;
    var tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (tag === 'label') {
      var forId = el.getAttribute('for');
      if (forId) {
        var byId = document.getElementById(forId);
        if (byId) return byId;
      }
      var inner = el.querySelector('input,select,textarea,[role="combobox"],[role="listbox"],button');
      if (inner) return inner;
      // label sits just before the field in the same group
      var sib = el.nextElementSibling;
      for (var i = 0; i < 3 && sib; i++, sib = sib.nextElementSibling) {
        var f = sib.matches && sib.matches('input,select,textarea,[role="combobox"],[role="listbox"]')
          ? sib : (sib.querySelector && sib.querySelector('input,select,textarea,[role="combobox"],[role="listbox"]'));
        if (f) return f;
      }
      var grp = el.closest('div,fieldset,section');
      if (grp) {
        var f2 = grp.querySelector('select,input,textarea,[role="combobox"],[role="listbox"]');
        if (f2) return f2;
      }
    }
    return el;
  }
  var el = null;
  if (sel) { try { el = document.querySelector(sel); } catch (e) {} }
  if (!el && txt) {
    var low = txt.trim().toLowerCase();
    var cand = Array.prototype.slice.call(document.querySelectorAll(
      'a,button,input,textarea,select,label,summary,[role],[onclick],[tabindex]'
    ));
    el = cand.filter(function(e){ return score(e) >= 0; }).find(function(e){
      var t = (e.innerText || e.value || e.getAttribute('aria-label') ||
               e.getAttribute('placeholder') || e.title || '').trim().toLowerCase();
      return t === low || (t.length > 0 && t.indexOf(low) !== -1);
    }) || null;
    if (!el) {
      var all = Array.prototype.slice.call(document.querySelectorAll('*'));
      el = all.find(function(e){
        return e.children.length === 0 && score(e) >= 0 &&
               (e.textContent || '').trim().toLowerCase() === low;
      }) || null;
    }
    if (!el && (low === 'submit' || low === 'check answer')) {
      var nextCandidate = cand.filter(function(e){ return score(e) >= 0; }).find(function(e){
        var t = (e.innerText || e.getAttribute('aria-label') || '').trim().toLowerCase();
        return new RegExp('next(?:\\s+question)?|continue|السؤال التالي', 'i').test(t);
      });
      if (nextCandidate) {
        el = nextCandidate;
      }
    }
    el = toControl(el);
  }
  if (!el && role) {
    var list = Array.prototype.slice.call(document.querySelectorAll('[role="' + role + '"]'));
    el = (name
      ? list.find(function(e){
          return ((e.getAttribute('aria-label') || e.innerText || '')
            .toLowerCase().indexOf(name.toLowerCase()) !== -1);
        })
      : list[0]) || null;
  }
  if (!el) return { found: false, reason: 'not_found' };
  try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
  var r = el.getBoundingClientRect();
  var tag = el.tagName.toLowerCase();
  return {
    found: true,
    x: r.left + r.width / 2,
    y: r.top + r.height / 2,
    w: r.width,
    h: r.height,
    tag: tag,
    editable: tag === 'input' || tag === 'textarea' || el.isContentEditable === true
  };
})`;

export async function resolveBox(session: CDPSession, target: ResolveTarget): Promise<ResolvedBox> {
  const expr =
    RESOLVE_FN +
    '(' +
    JSON.stringify(target?.selector || '') +
    ',' +
    JSON.stringify(target?.text || '') +
    ',' +
    JSON.stringify(target?.role || '') +
    ',' +
    JSON.stringify(target?.name || '') +
    ')';
  const box = await evaluate<ResolvedBox>(session, expr);
  return box || { found: false, x: 0, y: 0, w: 0, h: 0, reason: 'no_result' };
}

type MouseButton = 'left' | 'right' | 'middle';

function buttonsMask(button: MouseButton): number {
  return button === 'left' ? 1 : button === 'right' ? 2 : 4;
}

export async function mouseClick(
  session: CDPSession,
  x: number,
  y: number,
  opts: { button?: MouseButton; clickCount?: number } = {},
): Promise<void> {
  const button = opts.button || 'left';
  const clickCount = Math.max(1, opts.clickCount || 1);

  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
    button: 'none',
    buttons: 0,
  });

  for (let i = 1; i <= clickCount; i++) {
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button,
      buttons: buttonsMask(button),
      clickCount: i,
    });
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button,
      buttons: 0,
      clickCount: i,
    });
  }
}

export async function hover(session: CDPSession, x: number, y: number): Promise<void> {
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
    button: 'none',
    buttons: 0,
  });
}

const VK: Record<string, { code: string; keyCode: number; text?: string }> = {
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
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
  Space: { code: 'Space', keyCode: 32, text: ' ' },
  ' ': { code: 'Space', keyCode: 32, text: ' ' },
};

function modifierBits(modifiers?: string[]): number {
  if (!modifiers?.length) return 0;
  let bits = 0;
  for (const m of modifiers) {
    const k = m.toLowerCase();
    if (k === 'alt') bits |= 1;
    else if (k === 'ctrl' || k === 'control') bits |= 2;
    else if (k === 'meta' || k === 'command' || k === 'cmd') bits |= 4;
    else if (k === 'shift') bits |= 8;
  }
  return bits;
}

export async function pressKey(
  session: CDPSession,
  key: string,
  modifiers?: string[],
): Promise<void> {
  const special = VK[key];
  const isPrintable = !special && key.length === 1;
  const modBits = modifierBits(modifiers);

  const base = {
    modifiers: modBits,
    key: special ? (key === 'Space' ? ' ' : key) : key,
    code: special ? special.code : isPrintable ? `Key${key.toUpperCase()}` : key,
    windowsVirtualKeyCode: special ? special.keyCode : isPrintable ? key.toUpperCase().charCodeAt(0) : 0,
  };
  const text = special?.text ?? (isPrintable && modBits === 0 ? key : undefined);

  await session.send('Input.dispatchKeyEvent', {
    type: text ? 'keyDown' : 'rawKeyDown',
    ...base,
    ...(text ? { text } : {}),
  });
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

// Clears an <input>/<textarea>/contenteditable through React's own value setter so the
// framework's internal state resets, then lets Input.insertText do the real (trusted) typing.
const CLEAR_ACTIVE_FN = `(function(){
  var el = document.activeElement;
  if (!el) return false;
  var tag = el.tagName ? el.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea') {
    var proto = tag === 'input' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  if (el.isContentEditable) {
    el.textContent = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  return false;
})()`;

const READ_ACTIVE_VALUE_FN = `(function(){
  var el = document.activeElement;
  if (!el) return null;
  return typeof el.value === 'string' ? el.value : (el.textContent || null);
})()`;

export async function typeText(
  session: CDPSession,
  text: string,
  opts: { submit?: boolean; clear?: boolean } = {},
): Promise<{ value: string | null }> {
  if (opts.clear !== false) {
    await evaluate(session, CLEAR_ACTIVE_FN);
  }
  if (text) {
    await session.send('Input.insertText', { text });
  }
  if (opts.submit) {
    await settle(60);
    await pressKey(session, 'Enter');
  }
  const value = await evaluate<string | null>(session, READ_ACTIVE_VALUE_FN);
  return { value };
}

export async function scrollWheel(
  session: CDPSession,
  opts: { x?: number; y?: number; deltaX?: number; deltaY?: number },
): Promise<void> {
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseWheel',
    x: opts.x ?? 400,
    y: opts.y ?? 400,
    deltaX: opts.deltaX ?? 0,
    deltaY: opts.deltaY ?? 0,
  });
}

export interface SelectResult {
  ok: boolean;
  kind: 'native' | 'custom' | 'none';
  changed?: boolean;
  value?: string;
  matchedOption?: string;
  reason?: string;
  // For custom (non-native) dropdowns: viewport-centre of the trigger to CDP-click.
  trigger?: { x: number; y: number };
}

// Native <select>: the option popup is OS-native and can't be driven by synthetic mouse
// events, so set the value through the prototype setter + dispatch `input`/`change`
// (React listens for `change` on <select>). Non-native dropdowns get click-driven instead.
export async function selectOption(
  session: CDPSession,
  target: ResolveTarget,
  value: string,
): Promise<SelectResult> {
  const expr = `(function(sel, txt, role, name, val){
    function vis(el){
      if (!el) return false;
      var r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      var s = getComputedStyle(el);
      return s.visibility !== 'hidden' && s.display !== 'none';
    }
    function norm(s){ return String(s == null ? '' : s).trim().toLowerCase(); }
    var want = norm(val);

    // Resolve the field the same way resolveBox does (selector / text / role+name / label).
    var el = null;
    if (sel) { try { el = document.querySelector(sel); } catch (e) {} }
    if (!el && txt) {
      var low = norm(txt);
      var labels = Array.prototype.slice.call(document.querySelectorAll('label'));
      var lab = labels.find(function(l){ return norm(l.innerText).indexOf(low) !== -1; });
      if (lab) {
        var forId = lab.getAttribute('for');
        el = (forId && document.getElementById(forId)) ||
             lab.querySelector('select,input,[role="combobox"],[role="listbox"],button') ||
             (function(){
               var g = lab.closest('div,fieldset,section');
               return g ? g.querySelector('select,[role="combobox"],[role="listbox"]') : null;
             })();
      }
      if (!el) {
        var cand = Array.prototype.slice.call(document.querySelectorAll('select,[role="combobox"],[role="listbox"],[aria-haspopup]'));
        el = cand.find(function(e){
          return norm(e.getAttribute('aria-label')).indexOf(low) !== -1 ||
                 norm(e.innerText).indexOf(low) !== -1;
        }) || null;
      }
    }
    if (!el && role) {
      var byRole = Array.prototype.slice.call(document.querySelectorAll('[role="' + role + '"]'));
      el = (name ? byRole.find(function(e){ return norm(e.getAttribute('aria-label') || e.innerText).indexOf(norm(name)) !== -1; }) : byRole[0]) || null;
    }
    if (!el) el = document.querySelector('select');
    if (!el) return { ok: false, kind: 'none', reason: 'field_not_found' };

    try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}

    // A wrapper may contain the real <select>.
    var nativeSel = el.tagName.toLowerCase() === 'select'
      ? el
      : el.querySelector && el.querySelector('select');

    if (nativeSel) {
      var opts = Array.prototype.slice.call(nativeSel.options);
      var opt = opts.find(function(o){ return norm(o.value) === want || norm(o.text) === want; }) ||
                opts.find(function(o){ return norm(o.text).indexOf(want) !== -1 || want.indexOf(norm(o.text)) !== -1; }) ||
                opts.find(function(o){ return norm(o.label).indexOf(want) !== -1; });
      if (!opt) {
        return { ok: false, kind: 'native', reason: 'no_matching_option',
                 value: nativeSel.value,
                 options: opts.slice(0, 30).map(function(o){ return o.text.trim(); }) };
      }
      var before = nativeSel.value;
      var setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(nativeSel, opt.value);
      nativeSel.dispatchEvent(new Event('input', { bubbles: true }));
      nativeSel.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: nativeSel.value === opt.value, kind: 'native',
               changed: before !== nativeSel.value, value: nativeSel.value,
               matchedOption: opt.text.trim() };
    }

    // Custom dropdown — hand back the trigger box so CDP can click it, then click the option.
    var r = el.getBoundingClientRect();
    return { ok: true, kind: 'custom', trigger: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
  })(${JSON.stringify(target?.selector || '')}, ${JSON.stringify(target?.text || '')}, ${JSON.stringify(target?.role || '')}, ${JSON.stringify(target?.name || '')}, ${JSON.stringify(value)})`;

  return (await evaluate(session, expr)) as SelectResult;
}

// After a custom dropdown has been opened, find a freshly-visible option matching `value`
// and return its viewport-centre so CDP can click it with a trusted event.
export async function findOptionBox(
  session: CDPSession,
  value: string,
): Promise<{ found: boolean; x?: number; y?: number; text?: string }> {
  const expr = `(function(val){
    function norm(s){ return String(s == null ? '' : s).trim().toLowerCase(); }
    var want = norm(val);
    function vis(el){
      var r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      var s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none') return false;
      return r.top >= -4 && r.top < (window.innerHeight + 200);
    }
    var sels = '[role="option"],[role="menuitem"],[role="menuitemradio"],li,[data-value],option';
    var cand = Array.prototype.slice.call(document.querySelectorAll(sels)).filter(vis);
    var hit = cand.find(function(e){ return norm(e.innerText || e.textContent) === want || norm(e.getAttribute('data-value')) === want; }) ||
              cand.find(function(e){ var t = norm(e.innerText || e.textContent); return t && (t.indexOf(want) !== -1 || want.indexOf(t) !== -1); });
    if (!hit) return { found: false };
    try { hit.scrollIntoView({ block: 'center' }); } catch (e) {}
    var r = hit.getBoundingClientRect();
    return { found: true, x: r.left + r.width / 2, y: r.top + r.height / 2, text: (hit.innerText || hit.textContent || '').trim().slice(0, 60) };
  })(${JSON.stringify(value)})`;
  return (await evaluate(session, expr)) as { found: boolean; x?: number; y?: number; text?: string };
}

export async function drag(
  session: CDPSession,
  from: ResolveTarget,
  to: ResolveTarget,
): Promise<{ ok: boolean; error?: string }> {
  const a = await resolveBox(session, from);
  const b = await resolveBox(session, to);
  if (!a.found || !b.found) {
    return { ok: false, error: 'drag endpoint not found' };
  }
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: a.x,
    y: a.y,
    button: 'none',
    buttons: 0,
  });
  await session.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: a.x,
    y: a.y,
    button: 'left',
    buttons: 1,
    clickCount: 1,
  });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: a.x + ((b.x - a.x) * i) / steps,
      y: a.y + ((b.y - a.y) * i) / steps,
      button: 'left',
      buttons: 1,
    });
    await settle(16);
  }
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: b.x,
    y: b.y,
    button: 'left',
    buttons: 0,
    clickCount: 1,
  });
  return { ok: true };
}

export { getOrCreateCDPSession, settle };
