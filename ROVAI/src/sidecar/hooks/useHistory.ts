import { useCallback } from 'react';
import {
  saveConversation,
  getConversation,
  listConversations,
  deleteConversation,
} from '../../shared/storage/conversations';
import { recordTombstone } from '../../shared/sync/folder';
import type { Message } from '../state/types';

export interface HistoryEntry {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  pinned: boolean;
  /** Title + joined message contents (bounded) — for client-side search. */
  searchText: string;
}

/** Client-side search over title + joined message text. */
export function filterHistory(entries: HistoryEntry[], query: string): HistoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) => e.searchText.includes(q));
}

const createdAtCache: Record<string, number> = {};

export function durableHistoryMessages(messages: Message[]): Message[] {
  return messages.filter(
    (m) => (m.role === 'user' || m.role === 'assistant') && !m.hidden && !m.ephemeral,
  );
}

function titleFrom(messages: Message[]): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim());
  const raw = (firstUser?.content || 'New conversation').replace(/\s+/g, ' ').trim();
  return raw.length > 80 ? `${raw.slice(0, 80)}…` : raw;
}

/** Persist / list / load / delete conversations in IndexedDB. */
export function useHistory() {
  const persist = useCallback(async (id: string, messages: Message[]): Promise<void> => {
    const durable = durableHistoryMessages(messages);
    if (durable.length === 0) return;

    let pinned = false;
    let title: string | undefined;
    try {
      const existing = await getConversation(id);
      createdAtCache[id] = createdAtCache[id] ?? existing?.createdAt ?? Date.now();
      pinned = existing?.pinned ?? false;
      title = existing?.customTitle;
    } catch {
      createdAtCache[id] = createdAtCache[id] ?? Date.now();
    }

    try {
      await saveConversation({
        id,
        title: title ?? titleFrom(messages),
        customTitle: title,
        createdAt: createdAtCache[id],
        updatedAt: Date.now(),
        pinned,
        messages: durable.map((m) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant',
          content: m.content,
          timestamp: m.timestamp ?? Date.now(),
          hidden: m.hidden,
          ephemeral: m.ephemeral,
          courseSessionId: m.courseSessionId,
          courseLessonIdx: m.courseLessonIdx,
        })),
      });
    } catch {
      /* IDB unavailable — non-fatal */
    }
  }, []);

  const list = useCallback(async (): Promise<HistoryEntry[]> => {
    try {
      const all = await listConversations({ limit: 100, surface: 'sidecar' });
      return all
        .filter((c) => (c.messages?.length ?? 0) > 0)
        .map((c) => ({
          id: c.id,
          title: c.customTitle || c.title || 'Conversation',
          updatedAt: c.updatedAt || c.createdAt || 0,
          messageCount: c.messages?.length ?? 0,
          pinned: c.pinned ?? false,
          searchText: `${c.customTitle ?? ''} ${c.title ?? ''} ${(c.messages ?? [])
            .map((m) => m.content)
            .join(' ')}`
            .slice(0, 8000)
            .toLowerCase(),
        }))
        // Pinned first, then by recency.
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }, []);

  const load = useCallback(async (id: string): Promise<Message[] | null> => {
    try {
      const conv = await getConversation(id);
      if (!conv) return null;
      createdAtCache[id] = conv.createdAt ?? Date.now();
      return conv.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        status: 'complete' as const,
        timestamp: m.timestamp ?? Date.now(),
        hidden: m.hidden,
        ephemeral: m.ephemeral,
        courseSessionId: m.courseSessionId,
        courseLessonIdx: m.courseLessonIdx,
      }));
    } catch {
      return null;
    }
  }, []);

  const remove = useCallback(async (id: string): Promise<void> => {
    try {
      await deleteConversation(id);
      await recordTombstone(id); // so the deletion propagates to synced browsers
      delete createdAtCache[id];
    } catch {
      /* ignore */
    }
  }, []);

  const togglePin = useCallback(async (id: string): Promise<void> => {
    try {
      const conv = await getConversation(id);
      if (!conv) return;
      await saveConversation({ ...conv, pinned: !conv.pinned });
    } catch {
      /* ignore */
    }
  }, []);

  const rename = useCallback(async (id: string, title: string): Promise<boolean> => {
    const clean = title.trim();
    if (!clean) return false;
    try {
      const conv = await getConversation(id);
      if (!conv) return false;
      await saveConversation({ ...conv, customTitle: clean, title: clean });
      return true;
    } catch {
      return false;
    }
  }, []);

  return { persist, list, load, remove, togglePin, rename };
}
