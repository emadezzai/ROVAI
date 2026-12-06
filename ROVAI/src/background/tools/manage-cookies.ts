import { register } from './registry';
import type { ToolContext } from './context';
import { requestPermission } from './permissions';

export const MANAGE_COOKIES_SCHEMA = {
  description: 'Manage browser cookies (get, getAll, set, remove).',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        enum: ['get', 'getAll', 'set', 'remove'],
        description: 'Cookie operation to execute',
      },
      url: { type: 'string', description: 'Associated page URL for the cookie' },
      domain: { type: 'string', description: 'Domain for the cookie' },
      name: { type: 'string', description: 'Name of the cookie' },
      value: { type: 'string', description: 'Value when setting a cookie' },
      path: { type: 'string', default: '/' },
    },
    required: ['action'],
  },
};

export async function manageCookiesHandler(
  args: { action?: string; domain?: string; url?: string; name?: string; value?: string; path?: string; expirationDate?: number },
  ctx: ToolContext,
): Promise<unknown> {
  const action: string = args?.action || 'getAll';

  // Sensitive action: request permission
  const perm = await requestPermission(
    {
      type: 'accessCookies',
      details: { action, domain: args?.domain, url: args?.url },
    },
    ctx,
  );
  if (!perm.granted) {
    return { ok: false, error: 'Permission denied to access cookies' };
  }

  if (typeof chrome !== 'undefined' && chrome.cookies) {
    try {
      if (action === 'get') {
        const cookie = await chrome.cookies.get({
          url: args.url || `https://${args.domain}/`,
          name: args.name || '',
        });
        return { ok: true, cookie };
      }

      if (action === 'getAll') {
        const cookies = await chrome.cookies.getAll({
          domain: args.domain,
          url: args.url,
        });
        return { ok: true, count: cookies.length, cookies };
      }

      if (action === 'set') {
        const setCookie = await chrome.cookies.set({
          url: args.url || `https://${args.domain}/`,
          name: args.name || '',
          value: args.value || '',
          path: args.path || '/',
        });
        return { ok: true, cookie: setCookie };
      }

      if (action === 'remove') {
        const removed = await chrome.cookies.remove({
          url: args.url || `https://${args.domain}/`,
          name: args.name || '',
        });
        return { ok: true, removed };
      }
    } catch (err) {
      ctx.log('warn', `manage_cookies failed for action=${action}`, err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { ok: true, simulated: true, action, cookies: [] };
}

register('manage_cookies', MANAGE_COOKIES_SCHEMA, manageCookiesHandler);
