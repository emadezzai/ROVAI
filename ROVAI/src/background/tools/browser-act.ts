import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { MSG } from '../../shared/ipc/types';
import {
  getOrCreateCDPSession,
  resolveBox,
  mouseClick,
  hover as cdpHover,
  typeText,
  pressKey,
  scrollWheel,
  selectOption,
  findOptionBox,
  drag as cdpDrag,
  settle,
  type ResolveTarget,
} from './cdp-input';
import { showClickFeedback } from '../handlers/overlay';
import { getOverlay } from '../state';
import { runDomAction } from './dom-act';
import {
  resolveRef,
  resolveRefBox,
  getElementBox,
  scrollIntoView,
  jsClickNode,
  selectOptionOnNode,
  type RefBox,
} from '../capture/ax-snapshot';

/**
 * Resolve the target to a click box. A `ref` from page_snapshot goes straight
 * to a live backendNodeId (with stale re-resolution); anything else uses the
 * in-page selector/text/role resolver.
 */
async function resolveTargetBox(
  session: ReturnType<typeof getOrCreateCDPSession>,
  target: ResolveTarget & { ref?: string },
): Promise<RefBox & { found: boolean }> {
  if (target?.ref) {
    try {
      return await resolveRefBox(session, target.ref);
    } catch (err) {
      return {
        found: false,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  }
  return resolveBox(session, target);
}

export function actionToStatus(action: string): string {
  const map: Record<string, string> = {
    click: 'Clicking',
    double_click: 'Clicking',
    right_click: 'Clicking',
    type: 'Typing',
    fill: 'Typing',
    scroll: 'Scrolling',
    scroll_to: 'Scrolling',
    select: 'Finding_elements',
    drag: 'Dragging',
    wait: 'Waiting',
    screenshot: 'Taking_screenshot',
    read: 'Reading_page',
    hover: 'Finding_elements',
    press: 'Typing',
  };
  return map[action.toLowerCase()] || 'Working';
}

interface BrowserActArgs {
  action?: string;
  tabId?: number;
  target?: (ResolveTarget & { frameIndex?: number }) | string;
  selector?: string;
  text?: string;
  value?: string;
  submit?: boolean;
  clearExisting?: boolean;
  key?: string;
  modifiers?: string[];
  delta?: { x?: number; y?: number };
  x?: number;
  y?: number;
  from?: ResolveTarget;
  to?: ResolveTarget;
  timeout?: number;
  ms?: number;
  frameIndex?: number;
}

async function resolveFrameId(tabId: number, args: BrowserActArgs): Promise<number | undefined> {
  const frameIndex = (typeof args?.target === 'object' ? args.target?.frameIndex : undefined) ?? args?.frameIndex;
  if (typeof frameIndex !== 'number' || frameIndex <= 0 || typeof chrome === 'undefined' || !chrome.webNavigation?.getAllFrames) {
    return frameIndex === 0 ? 0 : undefined;
  }
  try {
    const frames = await chrome.webNavigation.getAllFrames({ tabId });
    return frames?.[frameIndex]?.frameId;
  } catch {
    return undefined;
  }
}

export const BROWSER_ACT_SCHEMA = {
  description: 'Perform a single browser interaction (click, type, scroll, hover, select, wait).',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        enum: [
          'click',
          'hover',
          'type',
          'select',
          'fill',
          'scroll',
          'scroll_to',
          'drag',
          'press',
          'wait',
          'screenshot',
          'read',
        ],
      },
      target: {
        type: 'object',
        properties: {
          ref: { type: 'string', description: 'Element ref from page_snapshot, e.g. "e7"' },
          selector: { type: 'string' },
          text: { type: 'string' },
          role: { type: 'string' },
          name: { type: 'string' },
          frameIndex: { type: 'number', default: 0 },
        },
      },
      text: { type: 'string' },
      delta: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
        },
      },
      tabId: { type: 'number' },
      timeout: { type: 'number' },
    },
    required: ['action'],
  },
};

function pickTarget(args: BrowserActArgs): ResolveTarget | undefined {
  if (args?.target && typeof args.target === 'object') return args.target as ResolveTarget;
  if (
    typeof args?.target === 'string' &&
    (args?.action === 'click' || args?.action === 'hover' || args?.action === 'scroll_to')
  ) {
    return { text: args.target };
  }
  if (args?.selector) return { selector: args.selector };
  if (args?.text && (args?.action === 'click' || args?.action === 'hover' || args?.action === 'scroll_to')) {
    return { text: args.text };
  }
  return undefined;
}

/**
 * Trusted-input path — drives the page through CDP (chrome.debugger).
 * Returns `{ ok: false }` (no error) when it can't resolve the target so the caller can
 * fall back to the content-script path.
 */
async function runCdpAction(
  tabId: number,
  action: string,
  args: BrowserActArgs,
): Promise<{ ok: boolean;[k: string]: unknown } | null> {
  const session = getOrCreateCDPSession(tabId);
  await session.attach();
  const target = pickTarget(args);

  switch (action) {
    case 'click':
    case 'double_click':
    case 'right_click': {
      const box = await resolveTargetBox(session, target || {});
      if (!box.found) {
        // Hidden/zero-size node — synthetic click directly on the DOM node.
        if (target?.ref && box.reason !== 'no_geometry') {
          return { ok: false, error: `Element not found: ${box.reason || JSON.stringify(target)}` };
        }
        if (target?.ref) {
          const { backendNodeId } = await resolveRef(session, target.ref);
          await jsClickNode(session, backendNodeId);
          await settle();
          return { ok: true, action, via: 'js_click' };
        }
        return { ok: false, error: `Element not found: ${JSON.stringify(target || {})}` };
      }
      await mouseClick(session, box.x, box.y, {
        button: action === 'right_click' ? 'right' : 'left',
        clickCount: action === 'double_click' ? 2 : 1,
      });
      showClickFeedback(tabId, box.x, box.y).catch(() => { });
      await settle();
      return { ok: true, action, element: { tag: box.tag }, at: { x: Math.round(box.x), y: Math.round(box.y) } };
    }

    case 'hover': {
      const box = await resolveTargetBox(session, target || {});
      if (!box.found) return { ok: false, error: 'Element not found for hover' };
      await cdpHover(session, box.x, box.y);
      return { ok: true, action: 'hover', element: { tag: box.tag } };
    }

    case 'type':
    case 'fill': {
      const text = args?.text ?? args?.value ?? '';
      if (target) {
        const box = await resolveTargetBox(session, target);
        if (!box.found) return { ok: false, error: `Input not found: ${JSON.stringify(target)}` };
        await mouseClick(session, box.x, box.y, { button: 'left', clickCount: 1 });
        await settle(60);
      }
      const res = await typeText(session, String(text), {
        submit: !!args?.submit,
        clear: args?.clearExisting !== false,
      });
      await settle();
      return { ok: true, action: 'type', value: res.value, submitted: !!args?.submit };
    }

    case 'press': {
      const key = args?.text || args?.key || 'Enter';
      await pressKey(session, String(key), args?.modifiers);
      await settle();
      return { ok: true, action: 'press', key };
    }

    case 'select': {
      const value = String(args?.text ?? args?.value ?? '');

      // Ref-targeted select: run the option picker on the resolved node.
      // Native <select> sets the value directly; a custom dropdown gets
      // clicked open then the matching option gets a trusted click.
      if (target?.ref) {
        const { backendNodeId } = await resolveRef(session, target.ref);
        const matched = await selectOptionOnNode(session, backendNodeId, value);
        if (matched !== null) {
          await settle();
          return { ok: true, action: 'select', value, matchedOption: matched, changed: true };
        }
        await scrollIntoView(session, backendNodeId);
        const box = await getElementBox(session, backendNodeId);
        if (!box.found) return { ok: false, error: 'select: target has no clickable geometry' };
        await mouseClick(session, box.x, box.y, { button: 'left', clickCount: 1 });
        showClickFeedback(tabId, box.x, box.y).catch(() => { });
        await settle(400);
        const opt = await findOptionBox(session, value);
        if (!opt.found || opt.x == null || opt.y == null) {
          return { ok: false, error: `Opened the dropdown but found no option matching "${value}"` };
        }
        await mouseClick(session, opt.x, opt.y, { button: 'left', clickCount: 1 });
        showClickFeedback(tabId, opt.x, opt.y).catch(() => { });
        await settle();
        return { ok: true, action: 'select', clickedOption: opt.text, changed: true };
      }

      const selTarget: ResolveTarget = target || (args?.selector ? { selector: args.selector } : {});
      const res = await selectOption(session, selTarget, value);

      if (res.kind === 'native') {
        if (res.ok) {
          await settle();
          return { ok: true, action: 'select', value: res.value, matchedOption: res.matchedOption, changed: res.changed };
        }
        return { ok: false, error: res.reason || 'no matching option', value: res.value, options: (res as { options?: unknown }).options };
      }

      if (res.kind === 'custom' && res.trigger) {
        // Open the dropdown, then click the matching option — both with trusted CDP clicks.
        await mouseClick(session, res.trigger.x, res.trigger.y, { button: 'left', clickCount: 1 });
        showClickFeedback(tabId, res.trigger.x, res.trigger.y).catch(() => { });
        await settle(400);
        const opt = await findOptionBox(session, value);
        if (!opt.found || opt.x == null || opt.y == null) {
          return { ok: false, error: `Opened the dropdown but found no option matching "${value}"` };
        }
        await mouseClick(session, opt.x, opt.y, { button: 'left', clickCount: 1 });
        showClickFeedback(tabId, opt.x, opt.y).catch(() => { });
        await settle();
        return { ok: true, action: 'select', clickedOption: opt.text, changed: true };
      }

      return { ok: false, error: res.reason || 'select failed' };
    }

    case 'scroll':
    case 'scroll_by': {
      const dy = args?.delta?.y ?? args?.y ?? 500;
      const dx = args?.delta?.x ?? args?.x ?? 0;
      await scrollWheel(session, { deltaX: dx, deltaY: dy });
      await settle();
      return { ok: true, action: 'scroll', by: { dx, dy } };
    }

    case 'scroll_to': {
      if (target) {
        const box = await resolveTargetBox(session, target); // already scrollIntoView'd
        return { ok: box.found, action: 'scroll_to', found: box.found };
      }
      await scrollWheel(session, { deltaY: args?.y ?? 500 });
      return { ok: true, action: 'scroll_to' };
    }

    case 'drag': {
      const from = args?.from || target;
      const to = args?.to;
      if (!from || !to) return { ok: false, error: 'drag needs from and to targets' };
      return { ...(await cdpDrag(session, from, to)), action: 'drag' };
    }

    case 'wait': {
      const ms = Math.min(Number(args?.timeout || args?.ms || 500), 5000);
      await new Promise((r) => setTimeout(r, ms));
      return { ok: true, action: 'wait', ms };
    }

    default:
      // Not a CDP-input action (screenshot/read handled by dedicated tools) — defer.
      return null;
  }
}

export async function browserActHandler(args: BrowserActArgs, ctx: ToolContext): Promise<unknown> {
  const action = String(args?.action || 'click').toLowerCase();
  await ctx.updateStatus(actionToStatus(action));

  const targetTabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!targetTabId) {
    return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found for browser_act') };
  }

  // When the overlay is up on this tab, the input barrier is eating every
  // trusted event — including CDP's, which is indistinguishable from real user
  // input. Synthetic events (isTrusted:false) pass through the barrier, so we
  // suspend/resume or fall back to the content-script path as needed.
  const barrierUp = getOverlay(targetTabId) != null;
  const frameId = await resolveFrameId(targetTabId, args);

  // CDP resolution currently targets the top frame. Frame-indexed actions use
  // the content-script path so the event lands in the requested iframe.
  const frameTargeted = frameId != null && frameId !== 0;

  // Every fallback records why it couldn't run the action — the final error
  // must say which path failed and why, not just "could not be executed".
  const reasons: string[] = [];
  if (frameTargeted) reasons.push('cdp: skipped — frame-targeted action uses content script');

  // The content-side action API takes flat args (args.selector / args.text /
  // args.role), while the tool schema nests them under `target`. Unwrap it so
  // {target:{text:'Submit'}} resolves the same way on every path.
  const contentArgs =
    args?.target && typeof args.target === 'object'
      ? { ...args, ...(args.target as Record<string, unknown>) }
      : typeof args?.target === 'string'
        ? { ...args, text: args.target }
        : args;

  // 1. Debugger-free DOM action first — avoids Chrome's "started debugging this browser"
  // infobar while handling [ref=eN] refs, clicks, React/Vue typing, Enter, select, and scroll.
  const domResult = await runDomAction(targetTabId, action, args, frameId);
  if (domResult && domResult.ok) {
    if (domResult.at && typeof domResult.at.x === 'number' && typeof domResult.at.y === 'number') {
      showClickFeedback(targetTabId, domResult.at.x, domResult.at.y).catch(() => {});
    }
    await settle();
    return { ...domResult, executed: true, verified: false };
  }
  if (domResult?.error) {
    reasons.push(`dom: ${domResult.error}`);
  }

  // 2. Content-script fallback (synthetic events, no debugger banner).
  if (typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
    try {
      const response = await chrome.tabs.sendMessage(
        targetTabId,
        { type: MSG.CALL_TOOL, payload: { action, args: contentArgs } },
        frameId == null ? undefined : { frameId },
      );
      if (response && response.ok !== false) {
        return { ...response, executed: true, verified: false };
      }
      reasons.push(
        `content-script: ${(response?.error as string) || 'no response from content script'}`,
      );
    } catch (err) {
      reasons.push(`content-script: ${err instanceof Error ? err.message : String(err)}`);
      ctx.log('warn', `browser_act message failed for action=${action}, trying CDP fallback`, err);
    }
  }

  // 3. CDP fallback ONLY for drag or when scripting execution was unavailable —
  // never attach chrome.debugger for an ordinary missing selector/text, which would pop up
  // Chrome's `"ROVAI" started debugging this browser` infobar unnecessarily.
  const needsCdp = action === 'drag' || !domResult;
  if (needsCdp && !frameTargeted && typeof chrome !== 'undefined' && chrome.debugger) {
    let barrierSuspended = false;
    if (barrierUp && typeof chrome.tabs?.sendMessage === 'function') {
      try {
        await chrome.tabs.sendMessage(targetTabId, { type: MSG.STOP_BLOCKING });
        barrierSuspended = true;
      } catch {
        /* tab may not have content script yet */
      }
    }
    try {
      const result = await runCdpAction(targetTabId, action, args);
      if (result && result.ok !== false) {
        return { ...result, executed: true, verified: false };
      }
      reasons.push(`cdp: ${(result?.error as string) || 'action not supported'}`);
      ctx.log('warn', `CDP ${action} could not resolve target`, result);
    } catch (err) {
      reasons.push(`cdp: ${err instanceof Error ? err.message : String(err)}`);
      ctx.log('warn', `CDP ${action} threw`, err);
    } finally {
      if (barrierSuspended && typeof chrome.tabs?.sendMessage === 'function') {
        try {
          await chrome.tabs.sendMessage(targetTabId, { type: MSG.START_BLOCKING });
        } catch {
          /* ignore */
        }
      }
    }
  }

  // 3. Last-resort direct execution via chrome.scripting.executeScript.
  if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: targetTabId },
        args: [action, args],
        func: (act: string, actArgs: BrowserActArgs) => {
          if (act === 'scroll' || act === 'scroll_by') {
            const dy = actArgs?.delta?.y || actArgs?.y || 400;
            const dx = actArgs?.delta?.x || actArgs?.x || 0;
            window.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
            return { ok: true, action: 'scroll', scrolled: { dx, dy } };
          }
          if (act === 'scroll_to') {
            const y = actArgs?.y ?? 0;
            const x = actArgs?.x ?? 0;
            window.scrollTo({ left: x, top: y, behavior: 'smooth' });
            return { ok: true, action: 'scroll_to', scrolledTo: { x, y } };
          }
          if (act === 'click' || act === 'double_click' || act === 'right_click') {
            const targetObj = typeof actArgs?.target === 'object' ? actArgs.target : undefined;
            const sel = targetObj?.selector;
            const txt =
              targetObj?.text ??
              (typeof actArgs?.target === 'string' ? actArgs.target : undefined);
            let el: HTMLElement | null = null;
            if (sel) el = document.querySelector(sel);
            if (!el && txt) {
              const all = Array.from(document.querySelectorAll('a, button, input, label, [role="button"], [role="radio"], [role="checkbox"], span, p, div'));
              el = (all.find((e) => (e as HTMLElement).innerText?.trim().toLowerCase().includes(txt.toLowerCase())) as HTMLElement) || null;
            }
            if (el) {
              try { el.scrollIntoView({ behavior: 'instant', block: 'center' }); } catch { }
              if (act === 'double_click') el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
              else if (act === 'right_click') el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
              else {
                // Dispatch full pointer and mouse sequence
                ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((evt) => {
                  el!.dispatchEvent(new MouseEvent(evt, { bubbles: true, cancelable: true, composed: true }));
                });

                // Radio / Checkbox activation
                let radioOrCheck: HTMLInputElement | null = null;
                if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
                  radioOrCheck = el;
                } else {
                  const label = el.closest('label');
                  if (label?.control instanceof HTMLInputElement) radioOrCheck = label.control;
                  else radioOrCheck = el.querySelector('input[type="radio"], input[type="checkbox"]') ||
                    el.closest('li, [role="radio"], div')?.querySelector('input[type="radio"], input[type="checkbox"]') || null;
                }
                if (radioOrCheck) {
                  radioOrCheck.checked = true;
                  try { radioOrCheck.click(); } catch { }
                  radioOrCheck.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
                  radioOrCheck.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
                }

                // Button / Submit activation
                const btn = (el instanceof HTMLButtonElement ? el : el.closest('button, [role="button"], input[type="submit"]')) as HTMLElement | null;
                if (btn) {
                  btn.removeAttribute('disabled');
                  btn.setAttribute('aria-disabled', 'false');
                  try { btn.click(); } catch { }
                  const form = (btn as HTMLButtonElement).form || btn.closest('form');
                  if (form && typeof form.requestSubmit === 'function') {
                    try { form.requestSubmit(btn instanceof HTMLButtonElement ? btn : undefined); } catch { }
                  }
                } else if (!radioOrCheck) {
                  try { el.click(); } catch { }
                }
              }
              return { ok: true, action: act, clicked: el.tagName, text: el.innerText };
            }
            return { ok: false, error: `Element not found for: ${sel || txt}` };
          }
          if (act === 'type' || act === 'fill') {
            const targetObj = typeof actArgs?.target === 'object' ? actArgs.target : undefined;
            const sel = targetObj?.selector || 'input, textarea';
            const val = actArgs?.text || '';
            const el = document.querySelector(sel) as HTMLInputElement | HTMLTextAreaElement | null;
            if (el) {
              el.focus();
              const proto =
                el instanceof HTMLTextAreaElement
                  ? HTMLTextAreaElement.prototype
                  : HTMLInputElement.prototype;
              const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
              if (setter) setter.call(el, val);
              else el.value = val;
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              return { ok: true, action: 'type', typed: val };
            }
            return { ok: false, error: `Input element not found for selector: ${sel}` };
          }
          if (act === 'wait') {
            return { ok: true, action: 'wait', ms: actArgs?.timeout ?? actArgs?.ms ?? 500 };
          }
          // Never fake success for an action this fallback can't perform.
          return { ok: false, error: `Action "${act}" not supported by the scripting fallback` };
        },
      });
      if (res?.result && typeof res.result === 'object') {
        const out = res.result as Record<string, unknown>;
        return { ...out, executed: out.ok !== false, verified: false };
      }
      // A frame-level injection failure lands here as {frameId, error} with no
      // result — or the result vanished because the click navigated the page.
      const frameErr = (res as { error?: { message?: string } } | undefined)?.error?.message;
      reasons.push(
        `scripting: ${frameErr || 'no result returned (the page may have navigated mid-action)'}`,
      );
    } catch (fallbackErr) {
      reasons.push(
        `scripting: ${fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)}`,
      );
      ctx.log('warn', 'browser_act scripting fallback error', fallbackErr);
    }
  } else {
    reasons.push('scripting: API unavailable');
  }

  return {
    ok: false,
    executed: false,
    verified: false,
    error: `Browser action "${action}" could not be executed on tab ${targetTabId}`,
    reasons,
  };
}

register('browser_act', BROWSER_ACT_SCHEMA, browserActHandler);
