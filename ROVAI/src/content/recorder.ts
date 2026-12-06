import { MSG } from '../shared/ipc/types';
import { buildSelector, describeElement, isSensitiveElement } from './selector';

declare global {
  interface Window {
    __rovaiRecorderCleanup?: () => void;
  }
}

export function installPageRecorder(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  // Privacy rule R4: top-frame only
  if (window.self !== window.top) return () => {};

  if (typeof window.__rovaiRecorderCleanup === 'function') {
    window.__rovaiRecorderCleanup();
  }

  let highlighted: HTMLElement | null = null;
  let prevOutline = '';

  const clearHighlight = () => {
    if (highlighted) {
      highlighted.style.outline = prevOutline;
      highlighted = null;
    }
  };

  const onMouseOver = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target || target === highlighted) return;
    clearHighlight();
    if (isSensitiveElement(target, false)) return;
    prevOutline = target.style.outline;
    target.style.outline = '2px solid #2563eb';
    highlighted = target;
  };

  const emit = (payload: {
    type: 'click' | 'change' | 'submit';
    selector?: string;
    label?: string;
    value?: string;
  }) => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: MSG.RECORDER_EVENT, payload }).catch(() => {});
    }
  };

  const onClick = (e: MouseEvent) => {
    const target = e.target as Element | null;
    if (!target || isSensitiveElement(target, false)) return;
    const tag = target.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    emit({
      type: 'click',
      selector: buildSelector(target),
      label: describeElement(target),
    });
  };

  const onChange = (e: Event) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
    if (!target || isSensitiveElement(target, false)) return;
    emit({
      type: 'change',
      selector: buildSelector(target),
      label: describeElement(target),
      value: typeof target.value === 'string' ? target.value.slice(0, 500) : '',
    });
  };

  const onSubmit = (e: Event) => {
    const form = e.target as HTMLFormElement | null;
    if (!form || isSensitiveElement(form, false)) return;
    const inputs = Array.from(form.querySelectorAll('input,textarea,select'));
    const hasSensitive = inputs.some((el) => isSensitiveElement(el, false));
    emit({
      type: 'submit',
      selector: buildSelector(form),
      label: hasSensitive ? 'Submit form' : describeElement(form),
    });
  };

  document.addEventListener('mouseover', onMouseOver, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('submit', onSubmit, true);

  const cleanup = () => {
    clearHighlight();
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('submit', onSubmit, true);
    delete window.__rovaiRecorderCleanup;
  };
  window.__rovaiRecorderCleanup = cleanup;
  return cleanup;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  installPageRecorder();
}
