import { MSG } from '../../shared/ipc/types';
import { prepareSavedWorkflowSteps } from '../../shared/skills/template';
import type { SkillStep } from '../../shared/skills/schema';
import { broadcast } from '../state';

export interface RecordedRawEvent {
  type: 'click' | 'change' | 'submit' | 'nav';
  selector?: string;
  label?: string;
  value?: string;
  url?: string;
}

interface RecordingSession {
  tabId: number;
  steps: SkillStep[];
  singleStepOnly?: boolean;
  onStep?: (step: SkillStep) => void;
}

const sessions = new Map<number, RecordingSession>();
let navHooked = false;

function eventToStep(ev: RecordedRawEvent, idx: number): SkillStep {
  const id = `rec-${Date.now()}-${idx}`;
  if (ev.type === 'nav') {
    return {
      id,
      type: 'open',
      instruction: `Open ${ev.url || 'page'}`,
      target: { url: ev.url || '' },
      onFail: 'stop',
    };
  }
  if (ev.type === 'submit') {
    return {
      id,
      type: 'act',
      instruction: `Submit ${ev.label || 'form'}`,
      target: { selector: ev.selector, label: ev.label },
      onFail: 'stop',
    };
  }
  if (ev.type === 'change') {
    const valSnippet = ev.value ? ` with "${ev.value}"` : '';
    return {
      id,
      type: 'act',
      instruction: `Fill ${ev.label || ev.selector || 'field'}${valSnippet}`,
      target: { selector: ev.selector, label: ev.label },
      onFail: 'stop',
    };
  }
  return {
    id,
    type: 'act',
    instruction: `Click ${ev.label || ev.selector || 'element'}`,
    target: { selector: ev.selector, label: ev.label },
    onFail: 'stop',
  };
}

function broadcastDraft(tabId: number, session: RecordingSession, active: boolean) {
  broadcast('sidecar', {
    type: MSG.RECORDER_EVENT,
    payload: {
      tabId,
      active,
      steps: session.steps,
    },
  });
}

function ensureNavHook() {
  if (navHooked || typeof chrome === 'undefined' || !chrome.webNavigation?.onCommitted) return;
  navHooked = true;
  chrome.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0) return;
    const sess = sessions.get(details.tabId);
    if (!sess) return;
    recordIncomingEvent(details.tabId, { type: 'nav', url: details.url });
  });
}

/**
 * Self-contained DOM listener injected into the top frame via chrome.scripting.executeScript.
 * Must contain zero external imports so MV3 function serialization runs without ReferenceErrors.
 */
function injectedPageRecorderMain() {
  if (window.self !== window.top) return;
  const w = window as unknown as { __rovaiRecorderCleanup?: () => void };
  if (typeof w.__rovaiRecorderCleanup === 'function') w.__rovaiRecorderCleanup();

  const SENSITIVE_TYPES = new Set(['password', 'hidden']);
  const SENSITIVE_AC = /^cc-/i;
  const isSensitive = (el: Element | null): boolean => {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName?.toUpperCase() ?? '';
    if (tag === 'INPUT') {
      const inp = el as HTMLInputElement;
      const t = (inp.getAttribute('type') || inp.type || 'text').toLowerCase();
      if (SENSITIVE_TYPES.has(t)) return true;
      if (SENSITIVE_AC.test((inp.getAttribute('autocomplete') || '').trim())) return true;
    }
    if (tag === 'TEXTAREA' || tag === 'SELECT') {
      if (SENSITIVE_AC.test((el.getAttribute('autocomplete') || '').trim())) return true;
    }
    return false;
  };
  const buildSel = (el: Element): string => {
    const tid = el.getAttribute('data-testid');
    if (tid) return `[data-testid="${tid.replace(/"/g, '\\"')}"]`;
    const aria = el.getAttribute('aria-label');
    if (aria) return `${el.tagName.toLowerCase()}[aria-label="${aria.replace(/"/g, '\\"')}"]`;
    const id = el.getAttribute('id');
    if (id) return `#${id}`;
    return el.tagName.toLowerCase();
  };
  const desc = (el: Element): string =>
    (
      el.getAttribute('aria-label') ||
      el.getAttribute('name') ||
      el.getAttribute('placeholder') ||
      (el.textContent || '').trim() ||
      el.tagName.toLowerCase()
    ).slice(0, 80);

  let hi: HTMLElement | null = null;
  let prev = '';
  const clearHi = () => {
    if (hi) {
      hi.style.outline = prev;
      hi = null;
    }
  };
  const onOver = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null;
    if (!t || t === hi) return;
    clearHi();
    if (isSensitive(t)) return;
    prev = t.style.outline;
    t.style.outline = '2px solid #2563eb';
    hi = t;
  };
  const sendEv = (payload: Record<string, unknown>) => {
    chrome.runtime?.sendMessage?.({ type: 'RECORDER_EVENT', payload })?.catch?.(() => {});
  };
  const onClick = (e: MouseEvent) => {
    const t = e.target as Element | null;
    if (!t || isSensitive(t)) return;
    const tag = t.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    sendEv({ type: 'click', selector: buildSel(t), label: desc(t) });
  };
  const onChange = (e: Event) => {
    const t = e.target as HTMLInputElement | null;
    if (!t || isSensitive(t)) return;
    sendEv({ type: 'change', selector: buildSel(t), label: desc(t), value: (t.value || '').slice(0, 500) });
  };
  const onSubmit = (e: Event) => {
    const f = e.target as HTMLFormElement | null;
    if (!f || isSensitive(f)) return;
    sendEv({ type: 'submit', selector: buildSel(f), label: desc(f) });
  };

  document.addEventListener('mouseover', onOver, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('submit', onSubmit, true);

  w.__rovaiRecorderCleanup = () => {
    clearHi();
    document.removeEventListener('mouseover', onOver, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('submit', onSubmit, true);
    delete w.__rovaiRecorderCleanup;
  };
}

export function recordIncomingEvent(tabId: number, ev: RecordedRawEvent): SkillStep | null {
  const sess = sessions.get(tabId);
  if (!sess) return null;
  const step = eventToStep(ev, sess.steps.length + 1);
  sess.steps.push(step);
  sess.onStep?.(step);
  broadcastDraft(tabId, sess, !sess.singleStepOnly);
  if (sess.singleStepOnly) {
    void stopRecording(tabId);
  }
  return step;
}

export async function startRecording(
  tabId: number,
  opts: { singleStepOnly?: boolean; onStep?: (step: SkillStep) => void } = {},
): Promise<{ ok: boolean; error?: string }> {
  ensureNavHook();
  const sess: RecordingSession = {
    tabId,
    steps: [],
    singleStepOnly: opts.singleStepOnly,
    onStep: opts.onStep,
  };
  sessions.set(tabId, sess);
  broadcastDraft(tabId, sess, true);

  if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        func: injectedPageRecorderMain,
      });
    } catch (err) {
      sessions.delete(tabId);
      broadcastDraft(tabId, sess, false);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { ok: true };
}

export async function stopRecording(tabId: number): Promise<SkillStep[]> {
  const sess = sessions.get(tabId);
  sessions.delete(tabId);

  if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
    await chrome.scripting
      .executeScript({
        target: { tabId },
        func: () => {
          const w = window as unknown as { __rovaiRecorderCleanup?: () => void };
          w.__rovaiRecorderCleanup?.();
        },
      })
      .catch(() => {});
  }

  const raw = sess?.steps ?? [];
  const prepared = raw.length > 0 ? prepareSavedWorkflowSteps(raw, []) : null;
  const finalSteps = prepared && prepared.ok ? prepared.steps : raw;
  broadcast('sidecar', {
    type: MSG.RECORDER_EVENT,
    payload: { tabId, active: false, steps: finalSteps },
  });
  return finalSteps;
}
