import { describe, it, expect, beforeEach, vi } from 'vitest';

const sent: unknown[] = [];

vi.mock('../../src/background/state', () => ({
  broadcast: vi.fn((_name: string, msg: unknown) => { sent.push(msg); return 1; }),
  state: { ports: new Map(), agentInstances: new Map() },
}));

vi.mock('../../src/shared/logger', () => ({
  createScopedLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

import { askUser, handleUserPromptMessage, pendingPromptCount } from '../../src/background/user-prompt';

describe('user-prompt (clarifying questions)', () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it('broadcasts PROMPT_USER_QUESTION and resolves on answer', async () => {
    const p = askUser('Which account?', { taskId: 't1', timeoutMs: 5000 });
    expect(pendingPromptCount()).toBe(1);
    const msg = sent[0] as { type: string; payload: { promptId: string; question: string } };
    expect(msg.type).toBe('PROMPT_USER_QUESTION');
    expect(msg.payload.question).toBe('Which account?');

    handleUserPromptMessage({
      type: 'USER_PROMPT_ANSWER',
      payload: { promptId: msg.payload.promptId, answer: 'the work one' },
    });
    await expect(p).resolves.toBe('the work one');
    expect(pendingPromptCount()).toBe(0);
  });

  it('rejects on CANCEL_USER_PROMPT', async () => {
    const p = askUser('Pick one', { timeoutMs: 5000 });
    const msg = sent[0] as { payload: { promptId: string } };
    handleUserPromptMessage({ type: 'CANCEL_USER_PROMPT', payload: { promptId: msg.payload.promptId } });
    await expect(p).rejects.toThrow('dismissed');
  });

  it('times out', async () => {
    vi.useFakeTimers();
    try {
      const p = askUser('Hello?', { timeoutMs: 1000 });
      const assertion = expect(p).rejects.toThrow('did not answer');
      await vi.advanceTimersByTimeAsync(1100);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns false for unrelated messages', () => {
    expect(handleUserPromptMessage({ type: 'PING' })).toBe(false);
  });
});
