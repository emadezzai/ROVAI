// Input barrier — capture-phase event blocker that lets synthetic events through
// and exempts the agent's "stop" button (when present).
//
// Register the full set of input events at capture
// phase with passive:false, then per-event check isTrusted + stop-button path
// before stopImmediatePropagation + preventDefault.

import { MSG } from '../shared/ipc/types';

export const EVENTS = [
  // Mouse
  'auxclick', 'click', 'dblclick', 'mousedown', 'mouseenter', 'mouseleave',
  'mousemove', 'mouseout', 'mouseover', 'mouseup', 'mousewheel', 'wheel',
  // Touch
  'touchcancel', 'touchend', 'touchmove', 'touchstart',
  // Keyboard
  'keydown', 'keyup', 'keypress',
  // Input / composition
  'beforeinput', 'input', 'textInput',
  'compositionstart', 'compositionend', 'compositionupdate',
  // Pointer
  'pointercancel', 'pointerdown', 'pointerenter', 'pointerleave',
  'pointermove', 'pointerout', 'pointerover', 'pointerrawupdate', 'pointerup',
  // Drag / drop
  'drag', 'dragend', 'dragenter', 'dragleave', 'dragover', 'dragstart', 'drop',
  // Selection / form
  'selectstart', 'contextmenu', 'change', 'beforetoggle', 'submit', 'reset',
] as const;

export type BarrierEvent = (typeof EVENTS)[number];

export const STOP_BUTTON_ID = 'rovai-stop-button';

const CURSOR_STYLE_ID = 'cc-barrier-cursor';

function cursorStyleText(stopId: string): string {
  return `
    html body *, html body *::before, html body *::after { cursor: progress !important; }
    html body #${stopId}, html body #${stopId} *,
    html body #cc-overlay-stop-button, html body #cc-overlay-stop-button * { cursor: pointer !important; }
  `;
}

export interface BarrierState {
  blocking: boolean;
  overlayActive: boolean;
  paused: boolean;
}

export interface BarrierOptions {
  getStopButtonId?: () => string;
}

export function installBarrier(opts: BarrierOptions = {}): {
  state: BarrierState;
  start: () => void;
  stop: () => void;
  handleMessage: (msg: { type: string; payload?: { isPaused?: boolean } }) => void;
} {
  const state: BarrierState = { blocking: false, overlayActive: false, paused: false };
  const stopId = opts.getStopButtonId ?? (() => STOP_BUTTON_ID);

  const block = (e: Event) => {
    if (!state.blocking) return;
    if (!e.isTrusted) return; // synthetic events pass through
    const targetBtn =
      document.getElementById(stopId()) ??
      document.getElementById('cc-overlay-stop-button');
    if (targetBtn) {
      try {
        const path = e.composedPath();
        if (path.includes(targetBtn)) return;
      } catch {
        /* composedPath may throw for cross-origin events */
      }
    }
    e.stopImmediatePropagation();
    e.preventDefault();
  };

  const attachCursorStyle = () => {
    if (document.getElementById(CURSOR_STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = CURSOR_STYLE_ID;
    el.textContent = cursorStyleText(stopId());
    document.documentElement.appendChild(el);
  };
  const detachCursorStyle = () => {
    document.getElementById(CURSOR_STYLE_ID)?.remove();
  };

  let attached = false;
  const attach = () => {
    if (attached) return;
    for (const ev of EVENTS) {
      window.addEventListener(ev, block, { capture: true, passive: false });
    }
    attachCursorStyle();
    attached = true;
  };
  const detach = () => {
    if (!attached) return;
    for (const ev of EVENTS) {
      window.removeEventListener(ev, block, { capture: true } as EventListenerOptions);
    }
    detachCursorStyle();
    attached = false;
  };

  const handleMessage = (msg: { type: string; payload?: { isPaused?: boolean } }) => {
    if (msg.type === MSG.START_OVERLAY) {
      state.overlayActive = true;
      state.paused = Boolean(msg.payload?.isPaused);
      state.blocking = !state.paused;
      if (state.blocking) attach();
      return;
    }
    if (msg.type === MSG.STOP_OVERLAY) {
      state.overlayActive = false;
      state.blocking = false;
      detach();
      return;
    }
    if (msg.type === MSG.START_BLOCKING) {
      state.blocking = true;
      attach();
      return;
    }
    if (msg.type === MSG.STOP_BLOCKING) {
      state.blocking = false;
      detach();
      return;
    }
  };

  return {
    state,
    start: attach,
    stop: detach,
    handleMessage,
  };
}
