import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { QuoteSelection } from '../hooks/useQuoteSelection';

export interface CommentPopoverProps {
  selection: QuoteSelection;
  locale?: 'ar' | 'en';
  onSubmit: (comment: string) => void;
  onCancel: () => void;
}

const WIDTH = 288;
const MARGIN = 8;

const STRINGS = {
  ar: {
    placeholder: 'اكتب تعليقك على النص ده…',
    add: 'أضف التعليق',
    cancel: 'إلغاء',
    hint: 'Enter للإضافة · Esc للإلغاء',
    title: 'تعليق على المقتطف',
  },
  en: {
    placeholder: 'Comment on this passage…',
    add: 'Add comment',
    cancel: 'Cancel',
    hint: 'Enter to add · Esc to cancel',
    title: 'Comment on selection',
  },
} as const;

/** Small card anchored to the selected passage, where the note is written. */
export const CommentPopover: React.FC<CommentPopoverProps> = ({
  selection,
  locale = 'ar',
  onSubmit,
  onCancel,
}) => {
  const s = STRINGS[locale] ?? STRINGS.ar;
  const [value, setValue] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  // Anchor under the selection, then pull back inside the panel on every edge.
  useLayoutEffect(() => {
    const height = cardRef.current?.offsetHeight ?? 150;
    const viewportW = window.innerWidth || WIDTH + MARGIN * 2;
    const viewportH = window.innerHeight || 600;

    let top = selection.rect.bottom + MARGIN;
    if (top + height > viewportH - MARGIN) {
      top = Math.max(MARGIN, selection.rect.top - height - MARGIN);
    }
    const left = Math.min(
      Math.max(MARGIN, selection.rect.left),
      Math.max(MARGIN, viewportW - WIDTH - MARGIN),
    );
    setPosition({ top, left });
  }, [selection.rect]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (!cardRef.current?.contains(e.target as Node)) onCancel();
    };
    document.addEventListener('keydown', onKeyDown, true);
    // Fires after the selection's own mouseup, so it never closes on open.
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onCancel]);

  const submit = () => {
    const text = value.trim();
    if (!text) return;
    onSubmit(text);
  };

  return (
    <div
      ref={cardRef}
      className="comment-popover"
      dir="auto"
      role="dialog"
      aria-label={s.title}
      data-testid="comment-popover"
      style={{ top: position.top, left: position.left, width: WIDTH }}
    >
      <div className="comment-popover-quote" dir="auto">
        {selection.text}
      </div>
      <textarea
        ref={textareaRef}
        className="comment-popover-input"
        dir="auto"
        rows={2}
        value={value}
        placeholder={s.placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        aria-label={s.placeholder}
      />
      <div className="comment-popover-actions">
        <span className="comment-popover-hint">{s.hint}</span>
        <div className="comment-popover-buttons">
          <button type="button" className="comment-popover-cancel" onClick={onCancel}>
            {s.cancel}
          </button>
          <button
            type="button"
            className="comment-popover-add"
            onClick={submit}
            disabled={!value.trim()}
          >
            {s.add}
          </button>
        </div>
      </div>
    </div>
  );
};
