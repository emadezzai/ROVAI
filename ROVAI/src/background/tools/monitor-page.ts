import { register } from './registry';
import type { ToolContext } from './context';
import { monitorPage, unmonitorPage, listMonitors } from '../monitors';

export const MONITOR_PAGE_SCHEMA = {
  description:
    'Watch a web page for content changes on an interval. ' +
    'Fires a notification when the page text changes. Use list/unmonitor to manage.',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: { type: 'string', enum: ['watch', 'unwatch', 'list'], default: 'watch' },
      url: { type: 'string', description: 'Page URL to monitor (watch only)' },
      interval_minutes: { type: 'number', default: 60, description: 'Check interval, min 30' },
      id: { type: 'string', description: 'Monitor id to stop (unwatch only)' },
    },
  },
};

export async function monitorPageHandler(
  args: { action?: string; url?: string; interval_minutes?: number; id?: string },
  _ctx: ToolContext,
): Promise<unknown> {
  const action = args?.action || 'watch';

  if (action === 'list') {
    return { ok: true, monitors: await listMonitors() };
  }
  if (action === 'unwatch') {
    const id = args?.id;
    if (!id) return { ok: false, error: 'id is required for unwatch' };
    return { ok: await unmonitorPage(id), id };
  }

  const url = args?.url;
  if (!url) return { ok: false, error: 'url is required for watch' };
  const result = await monitorPage(url, args?.interval_minutes);
  if ('error' in result) return { ok: false, error: result.error };
  return { ok: true, monitor: result };
}

register('monitor_page', MONITOR_PAGE_SCHEMA, monitorPageHandler);
