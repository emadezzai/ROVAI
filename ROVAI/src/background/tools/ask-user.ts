import { register } from './registry';
import type { ToolContext } from './context';
import { askUser } from '../user-prompt';

export const ASK_USER_SCHEMA = {
  description:
    'Ask the user a clarifying question and wait for their answer. Use when the ' +
    'request is ambiguous, a choice affects the outcome (which account, which file, ' +
    'which option), or you need information only the user has. The question appears ' +
    'in the side panel; the answer comes back as the tool result.',
  input_schema: {
    type: 'object' as const,
    properties: {
      question: { type: 'string', description: 'The question to ask the user' },
      timeout_seconds: { type: 'number', description: 'How long to wait (default 120)' },
    },
    required: ['question'],
  },
};

export async function askUserHandler(args: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  const question = String(args?.question || '').trim();
  if (!question) return { ok: false, error: 'question is required' };

  const timeoutMs = Math.min(Math.max(Number(args?.timeout_seconds) || 120, 10), 600) * 1000;
  try {
    const answer = await askUser(question, { taskId: ctx.taskId, timeoutMs });
    return { ok: true, answer };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('ask_user', ASK_USER_SCHEMA, askUserHandler);
