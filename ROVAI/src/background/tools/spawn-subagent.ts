import { register } from './registry';
import type { ToolContext } from './context';

export const SPAWN_SUBAGENT_SCHEMA = {
  description: 'Start a parallel browser-agent subtask. The agent executor handles the actual lifecycle.',
  input_schema: {
    type: 'object' as const,
    properties: { prompt: { type: 'string' }, activeTabId: { type: 'number' }, parentTaskId: { type: 'string' } },
    required: ['prompt'],
  },
};

// The AgentTask executor intercepts this name to create the subagent with the
// parent task's model credentials. This handler keeps the registry/schema in sync
// for direct tool-surface validation and non-agent callers receive a safe error.
export async function spawnSubagentHandler(_args: unknown, _ctx: ToolContext): Promise<unknown> {
  return { ok: false, error: 'spawn_subagent must be launched by an active agent task' };
}

register('spawn_subagent', SPAWN_SUBAGENT_SCHEMA, spawnSubagentHandler);
