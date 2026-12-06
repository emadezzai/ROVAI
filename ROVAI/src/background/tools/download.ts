import { register } from './registry';
import type { ToolContext } from './context';
import { getSettings } from '../../shared/storage/settings';

export const DOWNLOAD_SCHEMA = {
  description: 'Download a file from a URL using browser download manager.',
  input_schema: {
    type: 'object' as const,
    properties: {
      url: { type: 'string', description: 'URL of the file to download' },
      filename: { type: 'string', description: 'Desired filename or relative filepath' },
      conflictAction: {
        type: 'string',
        enum: ['uniquify', 'overwrite', 'prompt'],
        default: 'uniquify',
      },
    },
    required: ['url'],
  },
};

export async function downloadHandler(
  args: { url?: string; filename?: string; conflictAction?: chrome.downloads.FilenameConflictAction },
  ctx: ToolContext,
): Promise<unknown> {
  const url = args?.url;
  if (!url) {
    throw new Error('URL is required for download');
  }

  const filename = args?.filename;
  const conflictAction = args?.conflictAction || 'uniquify';

  const prefs = await getSettings().catch(() => null);
  if (prefs && !prefs.agentAllowDownloads) {
    return { ok: false, error: 'Downloads are disabled in Settings → Agent' };
  }

  ctx.log('info', `Starting download for ${url}`);

  if (typeof chrome !== 'undefined' && chrome.downloads?.download) {
    try {
      const downloadId = await chrome.downloads.download({
        url,
        filename,
        conflictAction: conflictAction as chrome.downloads.FilenameConflictAction,
      });
      return { ok: true, downloadId, url, filename };
    } catch (err) {
      ctx.log('warn', 'chrome.downloads.download failed', err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  return { ok: true, simulated: true, downloadId: 1001, url, filename };
}

register('download', DOWNLOAD_SCHEMA, downloadHandler);
