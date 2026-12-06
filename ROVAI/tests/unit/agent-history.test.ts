import { describe, it, expect } from 'vitest';
import { ConversationHistory } from '../../src/background/agent/history';

describe('10.T1 — Unit test: ConversationHistory', () => {
  it('creates empty history and computes zero token estimate initially', () => {
    const history = new ConversationHistory('task-test-1');
    expect(history.taskId).toBe('task-test-1');
    expect(history.messages).toEqual([]);
    expect(history.getTokenEstimate()).toBe(0);
  });

  it('adds user and assistant messages and formats into Anthropic structure', () => {
    const history = new ConversationHistory('task-test-2');
    history.addUserMessage('What is on the page?');
    history.addAssistantMessage('Reading page content...', [
      { id: 'tu_1', name: 'browser_read', input: { frameIndex: 0 } },
    ]);

    const messages = history.toAnthropicMessages();
    expect(messages.length).toBe(2);
    expect(messages[0].role).toBe('user');
    expect(messages[0].content).toBe('What is on the page?');

    expect(messages[1].role).toBe('assistant');
    const assistantContent = messages[1].content as unknown as Array<{ type: string; [k: string]: unknown }>;
    expect(assistantContent.some((b) => b.type === 'text' && b.text === 'Reading page content...')).toBe(true);
    expect(assistantContent.some((b) => b.type === 'tool_use' && b.name === 'browser_read')).toBe(true);
  });

  it('adds tool result and appends to or creates user message block', () => {
    const history = new ConversationHistory('task-test-3');
    history.addUserMessage('Search github history');
    history.addAssistantMessage('', [{ id: 'call_search', name: 'search_history', input: { query: 'github' } }]);
    history.addToolResult('call_search', [{ title: 'GitHub Repo', url: 'https://github.com' }]);

    const messages = history.toAnthropicMessages();
    expect(messages.length).toBe(3);
    expect(messages[2].role).toBe('user');

    const resultBlock = (messages[2].content as any[])[0];
    expect(resultBlock.type).toBe('tool_result');
    expect(resultBlock.tool_use_id).toBe('call_search');
    expect(resultBlock.content).toContain('GitHub Repo');
  });

  it('preserves visual observations as image blocks for the next model decision', () => {
    const history = new ConversationHistory('task-visual');
    history.addUserMessage([
      { type: 'text', text: 'Initial browser state' },
      {
        type: 'image',
        source: { type: 'base64', media_type: 'image/jpeg', data: 'abc123' },
      },
    ]);

    const content = history.messages[0].content as Array<{ type: string; source?: { data?: string } }>;
    expect(content).toHaveLength(2);
    expect(content[1].type).toBe('image');
    expect(content[1].source?.data).toBe('abc123');
  });

  it('computes positive token estimate and trims older messages when exceeding maxTokens', () => {
    const history = new ConversationHistory('task-test-4');
    history.addUserMessage('Initial request');

    for (let i = 0; i < 20; i++) {
      history.addAssistantMessage(`Long step description ${i} ` + 'x'.repeat(200));
      history.addUserMessage(`Intermediate user query ${i} ` + 'y'.repeat(200));
    }

    const beforeEstimate = history.getTokenEstimate();
    expect(beforeEstimate).toBeGreaterThan(1500);

    // Trim to 500 tokens
    history.trim(500);
    const afterEstimate = history.getTokenEstimate();
    expect(afterEstimate).toBeLessThanOrEqual(1000);
    expect(history.messages.length).toBeLessThan(40);
    // Initial user message should be preserved
    expect(history.messages[0].role).toBe('user');
    expect(history.messages[0].content).toBe('Initial request');
  });
});
