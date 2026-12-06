import { describe, it, expect } from 'vitest';
import { conversationReducer, initialState } from '../../src/sidecar/state/store';

const msg = {
  id: 'u1', role: 'user' as const, content: 'hi', status: 'complete' as const, timestamp: 1,
};

describe('conversation reset guards', () => {
  it('SET_SELECTION never clears messages', () => {
    const withMsg = conversationReducer(initialState, { type: 'ADD_MESSAGE', payload: msg });
    const after = conversationReducer(withMsg, {
      type: 'SET_SELECTION',
      payload: { text: 'selected text' },
    });
    expect(after.messages).toHaveLength(1);
    expect(after.selection?.text).toBe('selected text');
  });

  it('SET_CONVERSATION_ID adopts an id without wiping the thread', () => {
    const withMsg = conversationReducer(initialState, { type: 'ADD_MESSAGE', payload: msg });
    const after = conversationReducer(withMsg, {
      type: 'SET_CONVERSATION_ID',
      payload: { conversationId: 'conv-sw' },
    });
    expect(after.messages).toHaveLength(1);
    expect(after.conversationId).toBe('conv-sw');
  });

  it('SET_CONVERSATION_ID is a no-op when an id already exists', () => {
    const init = conversationReducer(initialState, {
      type: 'INIT_CONVERSATION',
      payload: { conversationId: 'conv-1' },
    });
    const after = conversationReducer(init, {
      type: 'SET_CONVERSATION_ID',
      payload: { conversationId: 'conv-2' },
    });
    expect(after.conversationId).toBe('conv-1');
  });
});
