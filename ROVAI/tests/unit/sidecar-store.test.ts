import { describe, it, expect } from 'vitest';
import { conversationReducer, initialState } from '../../src/sidecar/state/store';
import type { Message } from '../../src/sidecar/state/types';

describe('Sidecar store & reducer', () => {
  it('handles ADD_MESSAGE and APPEND_TO_MESSAGE', () => {
    const msg: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Hello',
      status: 'streaming',
      timestamp: Date.now(),
    };

    let state = conversationReducer(initialState, { type: 'ADD_MESSAGE', payload: msg });
    expect(state.messages.length).toBe(1);
    expect(state.messages[0].content).toBe('Hello');

    state = conversationReducer(state, {
      type: 'APPEND_TO_MESSAGE',
      payload: { id: 'm1', chunk: ' World' },
    });
    expect(state.messages[0].content).toBe('Hello World');
  });

  it('handles COMPLETE_MESSAGE with citations', () => {
    const msg: Message = {
      id: 'm2',
      role: 'assistant',
      content: 'Draft',
      status: 'streaming',
      timestamp: Date.now(),
    };
    let state = conversationReducer(initialState, { type: 'ADD_MESSAGE', payload: msg });
    state = conversationReducer(state, {
      type: 'COMPLETE_MESSAGE',
      payload: {
        id: 'm2',
        content: 'Final content',
        citations: [{ url: 'https://perpl.com', title: 'Perpl' }],
      },
    });

    expect(state.messages[0].content).toBe('Final content');
    expect(state.messages[0].status).toBe('complete');
    expect(state.messages[0].citations?.length).toBe(1);
    expect(state.isStreaming).toBe(false);
  });

  it('handles ADD_TOOL_CALL and UPDATE_TOOL_CALL', () => {
    const msg: Message = {
      id: 'm3',
      role: 'assistant',
      content: 'I will click',
      status: 'streaming',
      timestamp: Date.now(),
    };
    let state = conversationReducer(initialState, { type: 'ADD_MESSAGE', payload: msg });
    state = conversationReducer(state, {
      type: 'ADD_TOOL_CALL',
      payload: {
        messageId: 'm3',
        toolCall: {
          id: 'tc1',
          name: 'click',
          args: { selector: '#test' },
          status: 'running',
        },
      },
    });

    expect(state.messages[0].toolCalls?.length).toBe(1);
    expect(state.messages[0].toolCalls![0].name).toBe('click');
    expect(state.messages[0].toolCalls![0].status).toBe('running');

    state = conversationReducer(state, {
      type: 'UPDATE_TOOL_CALL',
      payload: {
        id: 'tc1',
        status: 'complete',
        result: { ok: true },
      },
    });

    expect(state.messages[0].toolCalls![0].status).toBe('complete');
    expect(state.messages[0].toolCalls![0].result).toEqual({ ok: true });
  });

  it('handles theme changes and clearing messages', () => {
    let state = conversationReducer(initialState, { type: 'SET_THEME', payload: 'dark' });
    expect(state.theme).toBe('dark');

    const msg: Message = {
      id: 'm4',
      role: 'user',
      content: 'Hi',
      status: 'complete',
      timestamp: Date.now(),
    };
    state = conversationReducer(state, { type: 'ADD_MESSAGE', payload: msg });
    expect(state.messages.length).toBe(1);

    state = conversationReducer(state, { type: 'CLEAR_MESSAGES' });
    expect(state.messages.length).toBe(0);
  });
});
