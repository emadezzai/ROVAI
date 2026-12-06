import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { saveConversation, getConversation, listConversations } from '../../src/shared/storage/conversations';

const conv = (id: string, over: Record<string, unknown> = {}) => ({
  id, title: `Title ${id}`, createdAt: 1, updatedAt: 1, messages: [
    { id: `m-${id}`, role: 'user' as const, content: 'hi', timestamp: 1 },
  ],
  pinned: false, ...over,
});

describe('conversation pin/rename', () => {
  beforeEach(async () => {
    indexedDB.deleteDatabase('rovai');
  });

  it('persists pinned + customTitle and sorts pinned first', async () => {
    await saveConversation(conv('a', { updatedAt: 100 }));
    await saveConversation(conv('b', { pinned: true, customTitle: 'My Thread', updatedAt: 50 }));
    await saveConversation(conv('c', { updatedAt: 200 }));

    const all = await listConversations({ limit: 10 });
    expect(all[0].id).toBe('b'); // pinned first regardless of recency
    const b = await getConversation('b');
    expect(b?.customTitle).toBe('My Thread');
    expect(b?.pinned).toBe(true);
  });
});
