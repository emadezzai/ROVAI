import { register } from './registry';
import type { ToolContext } from './context';
import { requestPermission } from './permissions';

export const CLEAR_BROWSING_DATA_SCHEMA = {
  description:
    'Clear browsing data (cache, cookies, history, downloads, form data, local storage). ' +
    'Destructive and irreversible — always confirm with the user first. ' +
    'Restrict scope with `since` (how far back) and the data-type flags.',
  input_schema: {
    type: 'object' as const,
    properties: {
      dataTypes: {
        type: 'array',
        items: {
          type: 'string',
          enum: ['cache', 'cookies', 'history', 'downloads', 'formData', 'localStorage', 'passwords'],
        },
        description: 'Which data types to remove. Defaults to ["cache"].',
      },
      since: {
        type: 'string',
        enum: ['hour', 'day', 'week', 'month', 'all'],
        default: 'hour',
        description: 'Time window to clear, counting back from now.',
      },
    },
  },
};

const SINCE_MS: Record<string, number> = {
  hour: 3600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 2_592_000_000,
  all: 0,
};

export async function clearBrowsingDataHandler(args: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  const types: string[] = Array.isArray(args?.dataTypes) && args.dataTypes.length ? args.dataTypes : ['cache'];
  const sinceKey = typeof args?.since === 'string' ? args.since : 'hour';
  const since = sinceKey === 'all' ? 0 : Date.now() - (SINCE_MS[sinceKey] ?? SINCE_MS.hour);

  const perm = await requestPermission(
    { type: 'clearBrowsingData', details: { dataTypes: types, since: sinceKey } },
    ctx,
  );
  if (!perm.granted) {
    return { ok: false, error: 'Permission denied by user to clear browsing data' };
  }

  if (typeof chrome === 'undefined' || !chrome.browsingData?.remove) {
    return { ok: true, simulated: true, cleared: types, since: sinceKey };
  }

  const removalOptions: chrome.browsingData.RemovalOptions = { since };
  const dataToRemove: chrome.browsingData.DataTypeSet = {};
  for (const t of types) {
    if (t === 'cache') dataToRemove.cache = true;
    else if (t === 'cookies') dataToRemove.cookies = true;
    else if (t === 'history') dataToRemove.history = true;
    else if (t === 'downloads') dataToRemove.downloads = true;
    else if (t === 'formData') dataToRemove.formData = true;
    else if (t === 'localStorage') dataToRemove.localStorage = true;
    else if (t === 'passwords') dataToRemove.passwords = true;
  }

  try {
    await chrome.browsingData.remove(removalOptions, dataToRemove);
    return { ok: true, cleared: types, since: sinceKey };
  } catch (err) {
    ctx.log('warn', 'clear_browsing_data failed', err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

register('clear_browsing_data', CLEAR_BROWSING_DATA_SCHEMA, clearBrowsingDataHandler);
