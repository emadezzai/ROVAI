import { register } from './registry';
import type { ToolContext } from './context';

export const MANAGE_PERMISSIONS_SCHEMA = {
  description:
    'Check or request optional Chrome extension permissions at runtime ' +
    '(e.g. "bookmarks", "history", "cookies", "browsingData", "downloads").',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: { type: 'string', enum: ['has', 'request', 'list'], description: 'Operation to perform.' },
      permissions: {
        type: 'array',
        items: { type: 'string' },
        description: 'Permission names for "has" / "request".',
      },
    },
    required: ['action'],
  },
};

export async function managePermissionsHandler(args: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  const action = args?.action;
  const permissions: string[] = Array.isArray(args?.permissions) ? args.permissions : [];

  if (typeof chrome === 'undefined' || !chrome.permissions) {
    return { ok: true, simulated: true, action };
  }

  try {
    if (action === 'list') {
      const all = await chrome.permissions.getAll();
      return { ok: true, permissions: all.permissions || [], origins: all.origins || [] };
    }
    const perms = { permissions } as chrome.permissions.Permissions;
    if (action === 'has') {
      const granted = await chrome.permissions.contains(perms);
      return { ok: true, action, permissions, granted };
    }
    if (action === 'request') {
      const granted = await chrome.permissions.request(perms);
      return { ok: true, action, permissions, granted };
    }
    return { ok: false, error: `Unsupported action: ${action}` };
  } catch (err) {
    ctx.log('warn', `manage_permissions ${action} failed`, err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('manage_permissions', MANAGE_PERMISSIONS_SCHEMA, managePermissionsHandler);
