import { useCallback, useEffect, useRef, useState } from 'react';

export interface QuoteSelection {
  text: string;
  /** Viewport rect of the selection, kept fresh while the list scrolls. */
  rect: { top: number; bottom: number; left: number; right: number };
  messageId?: string;
  role?: string;
}

const MIN_LENGTH = 2;
const MAX_QUOTE = 600;

function rectOf(range: Range): QuoteSelection['rect'] | null {
  const r = range.getBoundingClientRect();
  if (!r || (r.width === 0 && r.height === 0)) return null;
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
}

function elementOf(node: Node | null): HTMLElement | null {
  if (!node) return null;
  return (node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement) ?? null;
}

/**
 * Watches for text the user selects inside the thread and reports it once,
 * as a snapshot. The snapshot survives the DOM selection being dropped — which
 * happens the moment we focus the comment box — and follows the text while the
 * list scrolls.
 */
export function useQuoteSelection(
  containerRef: React.RefObject<HTMLElement | null>,
  enabled = true,
): { selection: QuoteSelection | null; clear: () => void } {
  const [selection, setSelection] = useState<QuoteSelection | null>(null);
  const rangeRef = useRef<Range | null>(null);

  const clear = useCallback(() => {
    rangeRef.current = null;
    setSelection(null);
  }, []);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;

    const capture = () => {
      const sel = window.getSelection?.();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < MIN_LENGTH) return;

      const range = sel.getRangeAt(0);
      const container = containerRef.current;
      const anchorEl = elementOf(range.commonAncestorContainer);
      // Only text inside the thread is quotable — not the composer, not a chip.
      if (!container || !anchorEl || !container.contains(anchorEl)) return;

      const rect = rectOf(range);
      if (!rect) return;

      const row = anchorEl.closest('[data-message-id]') as HTMLElement | null;
      rangeRef.current = range.cloneRange();
      setSelection({
        text: text.slice(0, MAX_QUOTE),
        rect,
        messageId: row?.dataset.messageId,
        role: row?.dataset.role,
      });
    };

    // Selection is only final on mouse/key release, so listen there rather than
    // on selectionchange (which fires for every character dragged over).
    const onPointerUp = () => window.setTimeout(capture, 0);
    document.addEventListener('mouseup', onPointerUp);
    document.addEventListener('keyup', onPointerUp);

    const reposition = () => {
      const range = rangeRef.current;
      if (!range) return;
      const rect = rectOf(range);
      setSelection((prev) => (prev && rect ? { ...prev, rect } : prev));
    };
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);

    return () => {
      document.removeEventListener('mouseup', onPointerUp);
      document.removeEventListener('keyup', onPointerUp);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [containerRef, enabled]);

  return { selection, clear };
}
