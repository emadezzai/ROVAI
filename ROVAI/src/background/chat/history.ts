import { createScopedLogger } from '../../shared/logger';
import { getConversation, saveConversation } from '../../shared/storage/conversations';
import type { GenericMessage } from '../../shared/llm/messages';

const log = createScopedLogger('chat/history');

const MAX_REBUILT_MESSAGES = 40;
const cache = new Map<string, GenericMessage[]>();

export interface GetHistoryOptions {
  isolated?: boolean;
  question?: string;
}

/**
 * Slice a message list to at most `max` recent entries while ensuring the first
 * message has `role: 'user'` (Anthropic/OpenAI/MiniMax reject leading assistant turns).
 */
export function sliceRecent(msgs: GenericMessage[], max = 20): GenericMessage[] {
  const sliced = msgs.length > max ? msgs.slice(msgs.length - max) : [...msgs];
  while (sliced.length > 1 && sliced[0].role !== 'user') {
    sliced.shift();
  }
  return sliced;
}

/**
 * Get conversation history for `convId`.
 * Returns `[]` when `isolated` is true.
 * On cache miss (or empty cached list — e.g. after MV3 SW recycle or before IDB persist),
 * rebuilds text-only history from IndexedDB (last 40 non-hidden, non-ephemeral turns).
 */
export async function get(
  convId: string,
  opts: GetHistoryOptions = {},
): Promise<GenericMessage[]> {
  if (opts.isolated || !convId) return [];

  const cached = cache.get(convId);
  if (cached && cached.length > 0) return cached;

  try {
    const conv = await getConversation(convId);
    if (!conv || !Array.isArray(conv.messages)) {
      return [];
    }

    let rebuilt: GenericMessage[] = conv.messages
      .filter(
        (m) =>
          !m.hidden &&
          !m.ephemeral &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0,
      )
      .slice(-MAX_REBUILT_MESSAGES)
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content.trim(),
      }));

    const trimmedQ = opts.question?.trim();
    if (
      trimmedQ &&
      rebuilt.length > 0 &&
      rebuilt[rebuilt.length - 1].role === 'user' &&
      rebuilt[rebuilt.length - 1].content === trimmedQ
    ) {
      rebuilt = rebuilt.slice(0, -1);
    }

    if (rebuilt.length > 0) {
      cache.set(convId, rebuilt);
    }
    return rebuilt;
  } catch (err) {
    log.warn(`Failed to rebuild history for ${convId} from IndexedDB:`, err);
    return [];
  }
}

export function append(convId: string, msgs: GenericMessage[]): void {
  if (!convId || msgs.length === 0) return;
  const list = cache.get(convId) ?? [];
  list.push(...msgs);
  if (list.length > 80) {
    list.splice(0, list.length - 80);
  }
  cache.set(convId, list);
}

/**
 * Durably persist a completed user+assistant turn into IndexedDB directly from
 * the background service worker so MV3 SW recycles or rapid follow-ups never lose memory.
 */
export async function persistTurn(
  convId: string,
  userText: string,
  assistantText: string,
): Promise<void> {
  if (!convId) return;
  const u = userText.trim();
  const a = assistantText.trim();
  if (!u && !a) return;
  try {
    const existing = await getConversation(convId);
    const now = Date.now();
    const prevMsgs = existing?.messages ? [...existing.messages] : [];
    const lastMsg = prevMsgs[prevMsgs.length - 1];
    // Avoid duplicating if the sidecar already persisted this exact turn.
    if (lastMsg?.role === 'assistant' && lastMsg.content.trim() === a) {
      return;
    }
    if (u && !(lastMsg?.role === 'user' && lastMsg.content.trim() === u)) {
      prevMsgs.push({
        id: `sw-u-${now}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: u,
        timestamp: now,
      });
    }
    if (a) {
      prevMsgs.push({
        id: `sw-a-${now + 1}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        content: a,
        timestamp: now + 1,
      });
    }
    const autoTitle = (existing?.customTitle || existing?.title || u || 'New conversation')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    await saveConversation({
      id: convId,
      title: autoTitle,
      customTitle: existing?.customTitle,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      pinned: existing?.pinned ?? false,
      messages: prevMsgs,
    });
  } catch (err) {
    log.warn(`Failed to persist turn for ${convId}:`, err);
  }
}

export function forget(convId: string): void {
  cache.delete(convId);
}

export function _resetForTests(): void {
  cache.clear();
}
