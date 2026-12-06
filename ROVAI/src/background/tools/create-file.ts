import { register } from './registry';
import type { ToolContext } from './context';
import { sanitizeFilename, isSafeMime } from '../../shared/util/download';

export const CREATE_FILE_SCHEMA = {
  description:
    'Create a local file (text or binary) and save it to the user\'s Downloads. ' +
    'Use this whenever the user asks you to "save", "export", or "download" ' +
    'a file you generated (Markdown notes, CSV tables, JSON configs, SVG ' +
    'diagrams, HTML snippets, code files, etc.). Binary payloads must be ' +
    'supplied as base64 in `contentBase64`.',
  input_schema: {
    type: 'object' as const,
    properties: {
      fileName: {
        type: 'string',
        description: 'Output filename including extension (e.g. "notes.md").',
      },
      content: {
        type: 'string',
        description: 'UTF-8 text content for the file. Use this for text formats.',
      },
      contentBase64: {
        type: 'string',
        description: 'Base64-encoded binary content. Use for PNG/JPG/PDF/etc.',
      },
      mime: {
        type: 'string',
        description: 'MIME type of the file (e.g. "text/markdown"). Defaults to text/plain.',
        default: 'text/plain;charset=utf-8',
      },
      saveAs: {
        type: 'boolean',
        description: 'Show a "Save As" dialog instead of saving silently. Defaults to false.',
      },
    },
    required: ['fileName'],
  },
};

const DEFAULT_MIME = 'text/plain;charset=utf-8';

interface CreateFileArgs {
  fileName?: string;
  content?: string;
  contentBase64?: string;
  mime?: string;
  saveAs?: boolean;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export async function createFileHandler(
  args: CreateFileArgs,
  ctx: ToolContext,
): Promise<unknown> {
  const rawFileName = args?.fileName;
  if (!rawFileName || typeof rawFileName !== 'string') {
    return { ok: false, error: 'fileName is required' };
  }

  const mime = (typeof args?.mime === 'string' && args.mime) || DEFAULT_MIME;
  if (!isSafeMime(mime)) {
    return {
      ok: false,
      error: `Refusing to write file with unsafe MIME type "${mime}". ` +
        'text/html, image/svg+xml, application/xhtml+xml, javascript-style ' +
        'types, and Microsoft Office macros are blocked.',
    };
  }

  let bytes: Uint8Array;
  if (typeof args?.contentBase64 === 'string' && args.contentBase64.length > 0) {
    try {
      const binary = atob(args.contentBase64);
      bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    } catch (err) {
      return { ok: false, error: `contentBase64 is not valid base64: ${String(err)}` };
    }
  } else if (typeof args?.content === 'string') {
    bytes = new TextEncoder().encode(args.content);
  } else {
    return { ok: false, error: 'Provide either `content` (text) or `contentBase64` (binary).' };
  }
  const byteSize = bytes.byteLength;

  const cleanName = sanitizeFilename(rawFileName);
  // eslint-disable-next-line no-control-regex -- compare against the same control-byte range sanitizeFilename strips
  if (cleanName !== rawFileName.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '_')) {
    ctx.log('warn', `create_file: sanitized filename from "${rawFileName}" to "${cleanName}"`);
  }

  if (typeof chrome === 'undefined' || !chrome.downloads?.download) {
    return { ok: false, error: 'chrome.downloads API is unavailable in this context.' };
  }

  // MV3 service workers have no DOM / URL.createObjectURL, so we hand
  // chrome.downloads a self-contained data: URL instead of a blob URL.
  const dataUrl = `data:${mime};base64,${bytesToBase64(bytes)}`;

  ctx.log('info', `create_file: ${cleanName} (${byteSize} bytes, ${mime})`);
  try {
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename: cleanName,
      saveAs: args?.saveAs === true,
      conflictAction: 'uniquify',
    });
    return {
      ok: true,
      fileName: cleanName,
      bytes: byteSize,
      mime,
      downloadId,
      trigger: 'chrome.downloads',
      message: `Saved ${cleanName} to your downloads.`,
    };
  } catch (err) {
    return { ok: false, error: `Download failed: ${String(err)}` };
  }
}

register('create_file', CREATE_FILE_SCHEMA, createFileHandler);
