import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { saveConversation } from '../../src/shared/storage/conversations';
import * as chatHistory from '../../src/background/chat/history';

describe('009 background/chat/history', () => {
  beforeEach(() => {
    chatHistory._resetForTests();
  });

  it('AC-01: rebuilds last 40 non-hidden non-ephemeral turns from IndexedDB and dedupes trailing question', async () => {
    const convId = `conv-idb-${Date.now()}`;
    const msgs = [];
    for (let i = 0; i < 45; i++) {
      msgs.push({
        id: `m-u-${i}`,
        role: 'user' as const,
        content: `user turn ${i}`,
        status: 'complete' as const,
        timestamp: 1000 + i * 2,
      });
      msgs.push({
        id: `m-a-${i}`,
        role: 'assistant' as const,
        content: `assistant turn ${i}`,
        status: 'complete' as const,
        timestamp: 1000 + i * 2 + 1,
      });
    }
    msgs.push({
      id: 'm-hidden',
      role: 'user' as const,
      content: 'secret hidden',
      status: 'complete' as const,
      timestamp: 5000,
      hidden: true,
    });
    msgs.push({
      id: 'm-ephemeral',
      role: 'assistant' as const,
      content: 'ephemeral note',
      status: 'complete' as const,
      timestamp: 5001,
      ephemeral: true,
    });
    msgs.push({
      id: 'm-latest',
      role: 'user' as const,
      content: 'follow up question',
      status: 'complete' as const,
      timestamp: 5002,
    });

    await saveConversation({
      id: convId,
      title: 'Test',
      pinned: false,
      createdAt: 1000,
      updatedAt: 5002,
      messages: msgs,
    });

    const t0 = performance.now();
    const rebuilt = await chatHistory.get(convId, {
      isolated: false,
      question: 'follow up question',
    });
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(200);
    // 40 messages taken before deduping trailing question -> 39
    expect(rebuilt.length).toBe(39);
    expect(rebuilt.some((m) => String(m.content).includes('secret hidden'))).toBe(false);
    expect(rebuilt.some((m) => String(m.content).includes('ephemeral note'))).toBe(false);
    expect(rebuilt[rebuilt.length - 1]).toEqual({
      role: 'assistant',
      content: 'assistant turn 44',
    });

    // isolated mode always returns []
    expect(await chatHistory.get(convId, { isolated: true, question: 'x' })).toEqual([]);
  });
});
