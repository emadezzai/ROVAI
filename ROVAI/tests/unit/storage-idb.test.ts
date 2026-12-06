import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  openDB,
  idbPut,
  idbGet,
  idbDelete,
  idbClear,
  STORES,
} from '../../src/shared/storage/idb';
import {
  saveConversation,
  getConversation,
  listConversations,
  deleteConversation,
} from '../../src/shared/storage/conversations';
import {
  addMemory,
  searchMemories,
} from '../../src/shared/storage/memories';

describe('14.T3 — Unit test: IndexedDB Wrapper & Repositories', () => {
  beforeEach(async () => {
    await idbClear(STORES.conversations);
    await idbClear(STORES.messages);
    await idbClear(STORES.memories);
  });

  it('opens IndexedDB database successfully with all stores created', async () => {
    const db = await openDB();
    expect(db.name).toBe('rovai');
    for (const storeName of Object.values(STORES)) {
      expect(db.objectStoreNames.contains(storeName)).toBe(true);
    }
  });

  it('puts and gets raw item from store', async () => {
    await idbPut(STORES.traces, { id: 't1', action: 'type', timestamp: 12345 });
    const item = await idbGet<any>(STORES.traces, 't1');
    expect(item).not.toBeNull();
    expect(item.action).toBe('type');

    await idbDelete(STORES.traces, 't1');
    expect(await idbGet(STORES.traces, 't1')).toBeNull();
  });

  it('saves, retrieves, lists, and cascade-deletes conversation', async () => {
    const conv = {
      id: 'conv_a1',
      title: 'Browser Automation Chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        { id: 'm1', role: 'user' as const, content: 'Open google.com', timestamp: Date.now() },
        { id: 'm2', role: 'assistant' as const, content: 'Navigating now.', timestamp: Date.now() },
      ],
      pinned: true,
    };

    await saveConversation(conv);

    const retrieved = await getConversation('conv_a1');
    expect(retrieved).not.toBeNull();
    expect(retrieved?.title).toBe('Browser Automation Chat');
    expect(retrieved?.messages.length).toBe(2);

    const list = await listConversations();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]?.id).toBe('conv_a1');

    await deleteConversation('conv_a1');
    expect(await getConversation('conv_a1')).toBeNull();
  });

  it('adds and searches memories by keyword and tag', async () => {
    await addMemory('Prefers dark mode theme in all settings', ['ui', 'theme']);
    await addMemory('Works primarily on TypeScript projects', ['coding', 'ts']);

    const searchUi = await searchMemories('dark mode');
    expect(searchUi.length).toBe(1);
    expect(searchUi[0]?.content).toContain('dark mode');

    const searchTag = await searchMemories('coding');
    expect(searchTag.length).toBe(1);
    expect(searchTag[0]?.tags).toContain('coding');
  });
});
