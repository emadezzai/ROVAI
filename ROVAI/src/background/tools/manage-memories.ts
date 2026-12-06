import { register } from './registry';
import type { ToolContext } from './context';
import { addMemory, searchMemories, deleteMemory } from '../../shared/storage/memories';

export const MANAGE_MEMORIES_SCHEMA = {
  description:
    'Manage long-term user memories. Use "add" when the user asks you to remember something ' +
    '(a preference, fact, name, timezone, habit). Use "list"/"search" to recall what you know, ' +
    '"delete" when the user asks to forget something. Memories persist across conversations.',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        enum: ['add', 'list', 'search', 'delete'],
        description: 'What to do with memories',
      },
      content: { type: 'string', description: 'Memory text (for action=add)' },
      tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags (for action=add)' },
      query: { type: 'string', description: 'Search text (for action=search)' },
      id: { type: 'string', description: 'Memory id (for action=delete)' },
      limit: { type: 'number', description: 'Max results (list/search, default 10)' },
    },
    required: ['action'],
  },
};

export async function manageMemoriesHandler(args: Record<string, unknown>, _ctx: ToolContext): Promise<unknown> {
  const action = String(args?.action || 'list');
  const limit = typeof args?.limit === 'number' ? args.limit : 10;

  switch (action) {
    case 'add': {
      const content = String(args?.content || '').trim();
      if (!content) return { ok: false, error: 'content is required for add' };
      const tags = Array.isArray(args?.tags) ? args.tags.map(String) : [];
      const mem = await addMemory(content, tags, 'auto');
      return { ok: true, id: mem.id, content: mem.content };
    }
    case 'search': {
      const q = String(args?.query || '');
      const hits = await searchMemories(q, limit);
      return {
        ok: true,
        count: hits.length,
        memories: hits.map((m) => ({ id: m.id, content: m.content, tags: m.tags })),
      };
    }
    case 'delete': {
      const id = String(args?.id || '');
      if (!id) return { ok: false, error: 'id is required for delete' };
      await deleteMemory(id);
      return { ok: true, deleted: id };
    }
    case 'list':
    default: {
      const hits = await searchMemories('', limit);
      return {
        ok: true,
        count: hits.length,
        memories: hits.map((m) => ({ id: m.id, content: m.content, tags: m.tags })),
      };
    }
  }
}

register('manage_memories', MANAGE_MEMORIES_SCHEMA, manageMemoriesHandler);
