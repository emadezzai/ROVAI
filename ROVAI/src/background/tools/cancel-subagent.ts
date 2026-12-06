import { register } from './registry';
import type { ToolContext } from './context';

export const CANCEL_SUBAGENT_SCHEMA = {
  description: 'Cancel a running subagent. The active agent executor owns the lifecycle.',
  input_schema: {
    type: 'object' as const,
    properties: { taskId: { type: 'string' }, reason: { type: 'string' } },
    required: ['taskId'],
  },
};

export async function cancelSubagentHandler(_args: unknown, _ctx: ToolContext): Promise<unknown> {
  return { ok: false, error: 'cancel_subagent must be launched by an active agent task' };
}

register('cancel_subagent', CANCEL_SUBAGENT_SCHEMA, cancelSubagentHandler);
