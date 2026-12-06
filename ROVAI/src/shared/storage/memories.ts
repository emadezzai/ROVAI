import { idbPut, idbGet, idbGetAll, idbDelete, STORES } from './idb';
import { Memory, MemorySchema } from './schemas';

export async function addMemory(
  content: string,
  tags: string[] = [],
  source: 'user' | 'auto' | 'inference' = 'user',
): Promise<Memory> {
  const memory: Memory = MemorySchema.parse({
    id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    content,
    tags,
    source,
    createdAt: Date.now(),
    lastAccessed: Date.now(),
  });

  await idbPut(STORES.memories, memory);
  return memory;
}

export async function getMemory(id: string): Promise<Memory | null> {
  const mem = await idbGet<Memory>(STORES.memories, id);
  if (!mem) return null;
  return MemorySchema.parse(mem);
}

export async function searchMemories(query: string, limit = 10): Promise<Memory[]> {
  const all = await idbGetAll<Memory>(STORES.memories);
  const q = query.toLowerCase().trim();
  if (!q) {
    return all.slice(0, limit);
  }

  return all
    .filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q)),
    )
    .sort((a, b) => (b.lastAccessed || b.createdAt) - (a.lastAccessed || a.createdAt))
    .slice(0, limit);
}

export async function deleteMemory(id: string): Promise<void> {
  await idbDelete(STORES.memories, id);
}

export function formatMemoriesBlock(memories: Memory[]): string {
  if (memories.length === 0) return '';
  const lines = memories.map((m) => `- ${m.content}`).join('\n');
  return `User memories (things the user asked you to remember or that you inferred):\n${lines}`;
}

// Recent memories for prompt injection — most recently touched first, capped.
export async function getMemoriesBlock(limit = 20): Promise<string> {
  try {
    const all = await idbGetAll<Memory>(STORES.memories);
    const recent = all
      .sort((a, b) => (b.lastAccessed || b.createdAt) - (a.lastAccessed || a.createdAt))
      .slice(0, limit);
    return formatMemoriesBlock(recent);
  } catch {
    return '';
  }
}
