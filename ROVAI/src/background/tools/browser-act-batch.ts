import { register } from './registry';
import type { ToolContext } from './context';
import { browserActHandler } from './browser-act';

export const BROWSER_ACT_BATCH_SCHEMA = {
  description:
    'Execute a short ordered batch of browser actions. Stop at the first failure; the agent receives every intermediate result and must verify the final state.',
  input_schema: {
    type: 'object' as const,
    properties: {
      actions: {
        type: 'array',
        maxItems: 8,
        items: {
          type: 'object',
          properties: {
            action: { type: 'string' },
            target: { type: 'object' },
            text: { type: 'string' },
            delta: { type: 'object' },
            timeout: { type: 'number' },
          },
          required: ['action'],
        },
      },
    },
    required: ['actions'],
  },
};

export async function browserActBatchHandler(
  args: { actions?: Array<Record<string, unknown>> },
  ctx: ToolContext,
): Promise<unknown> {
  const actions = Array.isArray(args?.actions) ? args.actions.slice(0, 8) : [];
  if (!actions.length) return { ok: false, error: 'actions must contain at least one browser action' };

  const results: unknown[] = [];
  for (const action of actions) {
    const result = await browserActHandler(action, ctx);
    results.push(result);
    if (!result || typeof result !== 'object' || (result as { ok?: boolean }).ok === false) {
      return { ok: false, executed: results.length, results, stoppedAt: results.length - 1 };
    }
  }
  return { ok: true, executed: results.length, results, verified: false };
}

register('browser_act_batch', BROWSER_ACT_BATCH_SCHEMA, browserActBatchHandler);
