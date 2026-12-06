// Insert generated text at the captured selection.
// Works on <input>, <textarea>, and contenteditable. Anything else (rich
// editors like Docs canvas) fails cleanly and the caller reports it.

export interface EditableTarget {
  element: HTMLElement;
  /** For input/textarea: selection offsets at capture time. */
  start?: number;
  end?: number;
  /** For contenteditable/plain DOM: the captured Range. */
  range?: Range;
}

export function editableFromSelection(): EditableTarget | null {
  if (typeof document === 'undefined') return null;

  const active = document.activeElement as HTMLElement | null;
  if (
    active &&
    (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')
  ) {
    const el = active as HTMLInputElement | HTMLTextAreaElement;
    return { element: el, start: el.selectionStart ?? undefined, end: el.selectionEnd ?? undefined };
  }

  const sel = window.getSelection?.();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    const range = sel.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const host = (node instanceof Element ? node : node.parentElement) as HTMLElement | null;
    const editable = host?.closest?.('[contenteditable=""], [contenteditable="true"]') as HTMLElement | null;
    if (editable) return { element: editable, range };
  }

  return null;
}

/** Replace the captured selection with `text`. Returns false when the target
 * isn't editable or the snapshot is gone. */
export function insertText(target: EditableTarget | null, text: string): boolean {
  if (!target || !target.element.isConnected) return false;

  const el = target.element;

  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const field = el as HTMLInputElement | HTMLTextAreaElement;
    const start = target.start ?? field.value.length;
    const end = target.end ?? start;
    // setRangeText keeps undo history and fires no events — fire input so
    // reactive frameworks (React/Vue) notice.
    field.focus();
    field.setRangeText(text, start, end, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  const editable =
    el.isContentEditable ||
    (el as { contentEditable?: string }).contentEditable === 'true' ||
    el.getAttribute('contenteditable') === '' ||
    el.getAttribute('contenteditable') === 'true';
  if (editable && target.range) {
    try {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(target.range);
      target.range.deleteContents();
      const node = document.createTextNode(text);
      target.range.insertNode(node);
      target.range.setStartAfter(node);
      target.range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(target.range);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
