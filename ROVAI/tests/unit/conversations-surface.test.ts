import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import {
  saveConversation,
  listConversations,
  conversationSurface,
} from '../../src/shared/storage/conversations';

const conv = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Title ${id}`,
  createdAt: 1,
  updatedAt: 1,
  messages: [{ id: `m-${id}`, role: 'user' as const, content: 'hi', timestamp: 1 }],
  pinned: false,
  ...over,
});

// fake-indexeddb keeps one DB open for the whole file — deleteDatabase blocks
// on the open connection, so ids accumulate; each test uses unique ids.
const savedIds: string[] = [];
const seed = async (...ids: string[]) => {
  for (const id of ids) {
    await saveConversation(conv(id));
    savedIds.push(id);
  }
};

describe('listConversations surface filter', () => {
  it('classifies ids by prefix', () => {
    expect(conversationSurface('ntp-123')).toBe('ntp');
    expect(conversationSurface('conv-1-123')).toBe('sidecar');
    expect(conversationSurface('random-id')).toBe('sidecar');
  });

  it("surface 'ntp' returns only ntp-* conversations", async () => {
    await seed('ntp-t1a', 'ntp-t1b', 'conv-t1-1', 'legacy-t1');

    const list = await listConversations({ limit: 100, surface: 'ntp' });
    const ids = list.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['ntp-t1a', 'ntp-t1b']));
    expect(ids.every((id) => id.startsWith('ntp-'))).toBe(true);
  });

  it("surface 'sidecar' returns everything except ntp-*", async () => {
    await seed('ntp-t2a', 'conv-t2-1', 'legacy-t2');

    const list = await listConversations({ limit: 100, surface: 'sidecar' });
    const ids = list.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['conv-t2-1', 'legacy-t2']));
    expect(ids.some((id) => id.startsWith('ntp-'))).toBe(false);
  });

  it('no surface returns all conversations (backup/sync compatibility)', async () => {
    await seed('ntp-t3a', 'conv-t3-1');

    const list = await listConversations({ limit: 100 });
    const ids = list.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(savedIds));
  });
});
