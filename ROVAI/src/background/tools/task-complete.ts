import { register } from './registry';
import type { ToolContext } from './context';

export const TASK_COMPLETE_SCHEMA = {
  description:
    'Declare the browser task complete only after verifying the requested end state. Include a concise summary of what was verified.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: { type: 'string', description: 'What was completed and verified.' },
      success: { type: 'boolean', default: true },
    },
    required: ['summary'],
  },
};

export async function taskCompleteHandler(
  args: { summary?: string; success?: boolean },
  _ctx: ToolContext,
): Promise<unknown> {
  const summary = String(args?.summary || '').trim();
  if (!summary) return { ok: false, complete: false, error: 'A verified completion summary is required' };
  return { ok: true, complete: true, success: args?.success !== false, summary };
}

register('task_complete', TASK_COMPLETE_SCHEMA, taskCompleteHandler);
