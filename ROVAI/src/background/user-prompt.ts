// Mid-task user questions — the agent asks, the sidecar answers.
//
// ask_user tool → askUser() → PROMPT_USER_QUESTION broadcast to the sidecar →
// user replies → USER_PROMPT_ANSWER comes back through chat.handle → the
// pending promise resolves and the tool result returns to the agent.

import { broadcast } from './state';
import { createScopedLogger } from '../shared/logger';

const log = createScopedLogger('user-prompt');

const DEFAULT_TIMEOUT_MS = 120_000;

interface Pending {
  resolve: (answer: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, Pending>();

export interface AskUserOptions {
  taskId?: string;
  timeoutMs?: number;
}

export function askUser(question: string, opts: AskUserOptions = {}): Promise<string> {
  const promptId = `pq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(promptId);
      reject(new Error('User did not answer in time'));
    }, timeoutMs);
    pending.set(promptId, { resolve, reject, timer });

    const sent = broadcast('sidecar', {
      type: 'PROMPT_USER_QUESTION',
      payload: { promptId, taskId: opts.taskId, question },
    });
    if (sent === 0) {
      clearTimeout(timer);
      pending.delete(promptId);
      reject(new Error('No sidecar connected to answer the question'));
    }
    log.info(`Asked user question ${promptId}`);
  });
}

/** Returns true if the message was consumed. */
export function handleUserPromptMessage(msg: { type: string; payload?: unknown }): boolean {
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};

  if (msg.type === 'USER_PROMPT_ANSWER') {
    const promptId = String(payload.promptId ?? '');
    const p = pending.get(promptId);
    if (!p) return true; // stale answer — swallow
    clearTimeout(p.timer);
    pending.delete(promptId);
    p.resolve(String(payload.answer ?? ''));
    return true;
  }

  if (msg.type === 'CANCEL_USER_PROMPT') {
    const promptId = String(payload.promptId ?? '');
    const p = pending.get(promptId);
    if (p) {
      clearTimeout(p.timer);
      pending.delete(promptId);
      p.reject(new Error('User dismissed the question'));
    }
    return true;
  }

  return false;
}

/** For tests. */
export function pendingPromptCount(): number {
  return pending.size;
}
