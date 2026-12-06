import { idbPut, idbGet, idbGetAll, idbGetAllByIndex, idbDelete, STORES } from './idb';
import { Conversation, ConversationSchema } from './schemas';

export async function saveConversation(conv: Conversation): Promise<void> {
  const validated = ConversationSchema.parse(conv);
  await idbPut(STORES.conversations, validated);
  for (const msg of validated.messages) {
    await idbPut(STORES.messages, {
      ...msg,
      conversationId: validated.id,
    });
  }
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const conv = await idbGet<Conversation>(STORES.conversations, id);
  if (!conv) return null;

  // Retrieve stored messages for this conversation if not embedded
  if (!conv.messages || conv.messages.length === 0) {
    const messages = await idbGetAllByIndex<Conversation['messages'][number]>(STORES.messages, 'conversationId', id);
    conv.messages = messages.sort((a, b) => a.timestamp - b.timestamp);
  }
  return ConversationSchema.parse(conv);
}

// NTP conversations are stored with an `ntp-` id prefix; everything else
// belongs to the sidecar. The two surfaces never list each other's threads.
export function conversationSurface(id: string): 'ntp' | 'sidecar' {
  return id.startsWith('ntp-') ? 'ntp' : 'sidecar';
}

export async function listConversations(
  options: { limit?: number; offset?: number; surface?: 'ntp' | 'sidecar' } = {},
): Promise<Conversation[]> {
  const { limit = 50, offset = 0, surface } = options;
  const all = await idbGetAll<Conversation>(STORES.conversations);
  return all
    .filter((c) => !surface || conversationSurface(c.id) === surface)
    // Pinned threads first, then by recency.
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(offset, offset + limit);
}

export async function deleteConversation(id: string): Promise<void> {
  // Cascade delete messages
  try {
    const messages = await idbGetAllByIndex<{ id: string }>(STORES.messages, 'conversationId', id);
    for (const msg of messages) {
      await idbDelete(STORES.messages, msg.id);
    }
  } catch {
    // ignore
  }
  await idbDelete(STORES.conversations, id);
}
