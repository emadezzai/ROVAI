import { describe, it, expect } from 'vitest';

import { composeCommentMessage } from '../../src/sidecar/lib/comments';
import { conversationReducer, initialState } from '../../src/sidecar/state/store';
import type { QuoteComment } from '../../src/sidecar/state/types';

const comment = (over: Partial<QuoteComment> = {}): QuoteComment => ({
  id: 'c1',
  quote: 'السطر المقتبس',
  comment: 'ده مش مظبوط',
  messageId: 'm1',
  ...over,
});

describe('composeCommentMessage', () => {
  it('returns the plain text when nothing is queued', () => {
    expect(composeCommentMessage([], 'أهلاً')).toBe('أهلاً');
  });

  it('quotes the passage above the note', () => {
    const out = composeCommentMessage([comment()], '', 'ar');
    expect(out).toContain('> السطر المقتبس');
    expect(out).toContain('ده مش مظبوط');
    expect(out).toContain('تعليق على جزء من ردّك:');
  });

  it('numbers multiple comments and keeps the typed message last', () => {
    const out = composeCommentMessage(
      [comment(), comment({ id: 'c2', quote: 'جزء تاني', comment: 'وضّح ده' })],
      'عدّل على الأساس ده',
      'ar',
    );
    expect(out).toContain('تعليقات على أجزاء من ردّك:');
    expect(out).toContain('1. ده مش مظبوط');
    expect(out).toContain('2. وضّح ده');
    expect(out.trim().endsWith('عدّل على الأساس ده')).toBe(true);
  });

  it('quotes every line of a multi-line passage', () => {
    const out = composeCommentMessage([comment({ quote: 'سطر\nتاني' })], '');
    expect(out).toContain('> سطر\n> تاني');
  });

  it('skips entries with an empty quote or note', () => {
    expect(composeCommentMessage([comment({ comment: '  ' })], 'نص')).toBe('نص');
  });

  it('uses English headings for the English locale', () => {
    expect(composeCommentMessage([comment()], '', 'en')).toContain('Comment on part of your answer:');
  });
});

describe('comment reducer', () => {
  it('queues, removes and clears comments', () => {
    let state = conversationReducer(initialState, { type: 'ADD_COMMENT', payload: comment() });
    state = conversationReducer(state, {
      type: 'ADD_COMMENT',
      payload: comment({ id: 'c2', quote: 'تاني' }),
    });
    expect(state.comments).toHaveLength(2);

    state = conversationReducer(state, { type: 'REMOVE_COMMENT', payload: { id: 'c1' } });
    expect(state.comments.map((c) => c.id)).toEqual(['c2']);

    state = conversationReducer(state, { type: 'CLEAR_COMMENTS' });
    expect(state.comments).toEqual([]);
  });

  it('replaces an earlier note on the same quote instead of stacking', () => {
    let state = conversationReducer(initialState, { type: 'ADD_COMMENT', payload: comment() });
    state = conversationReducer(state, {
      type: 'ADD_COMMENT',
      payload: comment({ id: 'c2', comment: 'رأي جديد' }),
    });
    expect(state.comments).toHaveLength(1);
    expect(state.comments[0].comment).toBe('رأي جديد');
  });

  it('drops queued comments whenever the thread changes', () => {
    const withComment = conversationReducer(initialState, {
      type: 'ADD_COMMENT',
      payload: comment(),
    });
    expect(conversationReducer(withComment, { type: 'CLEAR_MESSAGES' }).comments).toEqual([]);
    expect(
      conversationReducer(withComment, { type: 'NEW_CONVERSATION', payload: { id: 'x' } }).comments,
    ).toEqual([]);
    expect(
      conversationReducer(withComment, {
        type: 'LOAD_CONVERSATION',
        payload: { id: 'x', messages: [] },
      }).comments,
    ).toEqual([]);
    expect(
      conversationReducer({ ...withComment, activeTabId: 1 }, {
        type: 'SWITCH_TAB',
        payload: { tabId: 2 },
      }).comments,
    ).toEqual([]);
  });
});
