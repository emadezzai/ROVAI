import { register } from './registry';
import type { ToolContext } from './context';
import { sanitizeFilename } from '../../shared/util/download';
import { bytesToBase64 } from '../../shared/util/base64';
import { markdownToDocx, DOCX_MIME } from '../../shared/export/docx';
import { rowsToXlsx, rowsToCsv, XLSX_MIME } from '../../shared/export/xlsx';
import {
  transcriptToMarkdown,
  transcriptToRows,
  suggestFileName,
  visibleTurns,
  type TranscriptTurn,
} from '../../shared/export/transcript';
import { getTranscript } from '../transcript-store';
import { printJobKey } from '../../shared/export/print-job';

export const EXPORT_CONVERSATION_SCHEMA = {
  description:
    'Save the conversation (or any Markdown you compose) as a real file: PDF, ' +
    'Markdown, Word (.docx) or Excel (.xlsx/.csv). Use this whenever the user ' +
    'asks to save/export/download the chat, an answer, or a table — e.g. ' +
    '"احفظ المحادثة دي word", "export this as PDF", "حوّل الجدول ده لإكسل". ' +
    'Leave `content` empty to export the whole conversation; set it to export ' +
    'exactly the text you want (a summary, one answer, a table). PDF opens a ' +
    'print-ready page where the user picks "Save as PDF"; every other format is ' +
    'downloaded straight away.',
  input_schema: {
    type: 'object' as const,
    properties: {
      format: {
        type: 'string',
        enum: ['pdf', 'markdown', 'docx', 'xlsx', 'csv'],
        description: 'Output format. "word" maps to docx and "excel" to xlsx.',
      },
      content: {
        type: 'string',
        description:
          'Markdown to export. Omit to export the whole conversation transcript.',
      },
      title: { type: 'string', description: 'Document title, in the user\'s language.' },
      fileName: { type: 'string', description: 'Optional filename including extension.' },
      rows: {
        type: 'array',
        description:
          'Spreadsheet rows for xlsx/csv as an array of arrays (first row = headers). ' +
          'Omit to use the Markdown tables in `content`, or the conversation itself.',
        items: { type: 'array', items: { type: 'string' } },
      },
      sheetName: { type: 'string', description: 'Worksheet name for xlsx.' },
    },
    required: ['format'],
  },
};

type Format = 'pdf' | 'markdown' | 'docx' | 'xlsx' | 'csv';

interface ExportArgs {
  format?: string;
  content?: string;
  title?: string;
  fileName?: string;
  rows?: unknown;
  sheetName?: string;
  locale?: string;
}

const ALIASES: Record<string, Format> = {
  pdf: 'pdf',
  md: 'markdown',
  markdown: 'markdown',
  doc: 'docx',
  docx: 'docx',
  word: 'docx',
  msword: 'docx',
  xls: 'xlsx',
  xlsx: 'xlsx',
  excel: 'xlsx',
  sheet: 'xlsx',
  spreadsheet: 'xlsx',
  csv: 'csv',
};

export function normalizeFormat(raw: unknown): Format | null {
  if (typeof raw !== 'string') return null;
  return ALIASES[raw.trim().toLowerCase().replace(/^\./, '')] ?? null;
}

const EXTENSION: Record<Format, string> = {
  pdf: 'pdf',
  markdown: 'md',
  docx: 'docx',
  xlsx: 'xlsx',
  csv: 'csv',
};

function normalizeRows(raw: unknown): string[][] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const rows = raw
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) => row.map((cell) => (cell == null ? '' : String(cell))));
  return rows.length ? rows : null;
}

async function saveBytes(
  bytes: Uint8Array,
  fileName: string,
  mime: string,
  ctx: ToolContext,
): Promise<{ ok: boolean; fileName?: string; bytes?: number; downloadId?: number; error?: string; message?: string }> {
  if (typeof chrome === 'undefined' || !chrome.downloads?.download) {
    return { ok: false, error: 'chrome.downloads API is unavailable in this context.' };
  }
  const clean = sanitizeFilename(fileName);
  // The service worker has no URL.createObjectURL, so the bytes travel as a data: URL.
  const dataUrl = `data:${mime};base64,${bytesToBase64(bytes)}`;
  try {
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename: clean,
      conflictAction: 'uniquify',
    });
    ctx.log('info', `export_conversation: saved ${clean} (${bytes.byteLength} bytes)`);
    return {
      ok: true,
      fileName: clean,
      bytes: bytes.byteLength,
      downloadId,
      message: `Saved ${clean} to the user's downloads.`,
    };
  } catch (err) {
    return { ok: false, error: `Download failed: ${String(err)}` };
  }
}

async function openPrintView(
  payload: {
    kind?: 'document' | 'conversation';
    title: string;
    url?: string;
    markdown: string;
    turns?: Array<{ role: 'user' | 'assistant'; content: string; timestamp?: number }>;
    exportedAt?: number;
    locale: string;
  },
  ctx: ToolContext,
): Promise<{ ok: boolean; error?: string; message?: string }> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.create) {
    return { ok: false, error: 'chrome.tabs API is unavailable in this context.' };
  }
  const jobId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const key = printJobKey(jobId);
  try {
    await chrome.storage.session.set({ [key]: payload });
  } catch (err) {
    return { ok: false, error: `Could not stage the print job: ${String(err)}` };
  }
  try {
    await chrome.tabs.create({
      url: chrome.runtime.getURL(`src/export/print.html?job=${encodeURIComponent(jobId)}`),
      active: true,
    });
  } catch (err) {
    return { ok: false, error: `Could not open the print view: ${String(err)}` };
  }
  ctx.log('info', `export_conversation: opened print view ${jobId}`);
  return {
    ok: true,
    message:
      'Opened a print-ready page and started the browser print dialog. Tell the user ' +
      'to choose "Save as PDF" (Destination) and press Save.',
  };
}

export async function exportConversationHandler(
  args: ExportArgs,
  ctx: ToolContext,
): Promise<unknown> {
  const format = normalizeFormat(args?.format);
  if (!format) {
    return {
      ok: false,
      error: `Unsupported format "${String(args?.format)}". Use pdf, markdown, docx (word) or xlsx (excel)/csv.`,
    };
  }

  const locale = args?.locale === 'en' ? 'en' : 'ar';
  const stored = getTranscript(ctx.activeTabId);
  const turns: TranscriptTurn[] =
    typeof args?.content === 'string' && args.content.trim()
      ? [{ role: 'assistant', content: args.content }]
      : visibleTurns(stored);

  if (!turns.length) {
    return {
      ok: false,
      error:
        'Nothing to export yet — the conversation is empty. Pass the text to export in `content`.',
    };
  }

  const meta = { title: args?.title, exportedAt: Date.now(), locale } as const;
  const markdown =
    typeof args?.content === 'string' && args.content.trim()
      ? args.content
      : transcriptToMarkdown(turns, meta);

  const fileName =
    (typeof args?.fileName === 'string' && args.fileName.trim()) ||
    suggestFileName(meta, EXTENSION[format]);

  switch (format) {
    case 'markdown':
      return saveBytes(
        new TextEncoder().encode(markdown),
        fileName,
        'text/markdown;charset=utf-8',
        ctx,
      );

    case 'docx':
      return saveBytes(
        markdownToDocx(markdown, { title: args?.title }),
        fileName,
        DOCX_MIME,
        ctx,
      );

    case 'xlsx':
    case 'csv': {
      const rows = normalizeRows(args?.rows) ?? transcriptToRows(turns, meta);
      if (format === 'csv') {
        return saveBytes(
          new TextEncoder().encode(rowsToCsv(rows)),
          fileName,
          'text/csv;charset=utf-8',
          ctx,
        );
      }
      return saveBytes(
        rowsToXlsx(rows, { sheetName: args?.sheetName || args?.title }),
        fileName,
        XLSX_MIME,
        ctx,
      );
    }

    case 'pdf': {
      const isWholeConversation = !(typeof args?.content === 'string' && args.content.trim());
      return openPrintView(
        {
          kind: isWholeConversation ? 'conversation' : 'document',
          title: args?.title || fileName.replace(/\.pdf$/i, ''),
          markdown,
          ...(isWholeConversation
            ? {
                turns: turns.map((t) => ({
                  role: t.role === 'user' ? ('user' as const) : ('assistant' as const),
                  content: t.content.trim(),
                  ...(typeof t.timestamp === 'number' ? { timestamp: t.timestamp } : {}),
                })),
                exportedAt: meta.exportedAt,
              }
            : {}),
          locale,
        },
        ctx,
      );
    }
  }
}

register('export_conversation', EXPORT_CONVERSATION_SCHEMA, exportConversationHandler);
