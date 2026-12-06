import { describe, it, expect } from 'vitest';
import { toAnthropicMessages, type GenericMessage } from '../../src/shared/llm/messages';

describe('6.T3 — File test: message converter (toAnthropicMessages)', () => {
  it('converts standard user and assistant messages', () => {
    const input: GenericMessage[] = [
      { role: 'user', content: 'What is the capital of France?' },
      { role: 'assistant', content: 'The capital of France is Paris.' },
    ];

    const result = toAnthropicMessages(input);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      role: 'user',
      content: 'What is the capital of France?',
    });
    expect(result[1]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'The capital of France is Paris.' }],
    });
  });

  it('filters out system messages', () => {
    const input: GenericMessage[] = [
      { role: 'system', content: 'You are an agent.' },
      { role: 'user', content: 'Hello' },
    ];

    const result = toAnthropicMessages(input);
    expect(result).toHaveLength(1);
    expect(result[0].role).toBe('user');
  });

  it('correctly maps tool_use and tool_result blocks', () => {
    const input: GenericMessage[] = [
      { role: 'user', content: 'Click the button' },
      {
        role: 'assistant',
        content: 'I will click it now.',
        toolCalls: [
          {
            id: 'call-123',
            name: 'browser_act',
            args: { action: 'click', target: { selector: '#btn' } },
          },
        ],
      },
      {
        role: 'tool',
        toolResult: {
          toolCallId: 'call-123',
          content: { ok: true },
        },
      },
    ];

    const result = toAnthropicMessages(input);
    expect(result).toHaveLength(3);

    // Check assistant tool_use block
    const assistantMsg = result[1];
    expect(assistantMsg.role).toBe('assistant');
    expect(Array.isArray(assistantMsg.content)).toBe(true);
    const blocks = assistantMsg.content as any[];
    expect(blocks).toContainEqual({ type: 'text', text: 'I will click it now.' });
    expect(blocks).toContainEqual({
      type: 'tool_use',
      id: 'call-123',
      name: 'browser_act',
      input: { action: 'click', target: { selector: '#btn' } },
    });

    // Check tool_result wrapped in user role
    const toolResultMsg = result[2];
    expect(toolResultMsg.role).toBe('user');
    expect(Array.isArray(toolResultMsg.content)).toBe(true);
    const userBlocks = toolResultMsg.content as any[];
    expect(userBlocks[0]).toEqual({
      type: 'tool_result',
      tool_use_id: 'call-123',
      content: JSON.stringify({ ok: true }),
      is_error: undefined,
    });
  });
});
