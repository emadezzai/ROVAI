import { printJobKey, type PrintJob, type PrintTurn } from './print-job';
import { transcriptToMarkdown, visibleTurns, type TranscriptTurn } from './transcript';

export interface ExportConversationPdfOptions {
  title?: string;
  url?: string;
  locale?: 'ar' | 'en';
  turns: TranscriptTurn[];
}

export interface ExportConversationPdfResult {
  ok: boolean;
  jobId?: string;
  turnCount?: number;
  reason?: string;
}

/**
 * Stages a structured conversation PrintJob in `chrome.storage.session` and opens
 * `src/export/print.html?job=<id>` in a new tab so Chrome renders RTL Arabic,
 * borders, Markdown, code blocks, and Mermaid diagrams cleanly for "Save as PDF".
 */
export async function exportConversationToPdf(
  opts: ExportConversationPdfOptions,
): Promise<ExportConversationPdfResult> {
  const clean = visibleTurns(opts.turns);
  if (clean.length === 0) {
    return { ok: false, reason: 'empty' };
  }

  const locale: 'ar' | 'en' = opts.locale === 'en' ? 'en' : 'ar';
  const exportedAt = Date.now();
  const firstUser = clean.find((t) => t.role === 'user');
  const defaultTitle =
    (firstUser?.content || (locale === 'ar' ? 'محادثة ROVAI' : 'ROVAI Conversation'))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
  const title = (opts.title || defaultTitle).trim();

  const turns: PrintTurn[] = clean.map((t) => ({
    role: t.role === 'user' ? 'user' : 'assistant',
    content: t.content.trim(),
    ...(typeof t.timestamp === 'number' ? { timestamp: t.timestamp } : {}),
  }));

  const markdown = transcriptToMarkdown(turns, {
    title,
    url: opts.url,
    exportedAt,
    locale,
  });

  const jobId = `pdf-${exportedAt}-${Math.random().toString(36).slice(2, 7)}`;
  const job: PrintJob = {
    kind: 'conversation',
    title,
    url: opts.url,
    locale,
    exportedAt,
    turns,
    markdown,
  };

  if (typeof chrome !== 'undefined' && chrome.storage?.session) {
    await chrome.storage.session.set({ [printJobKey(jobId)]: job });
  }

  const url =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL(`src/export/print.html?job=${encodeURIComponent(jobId)}`)
      : `../export/print.html?job=${encodeURIComponent(jobId)}`;

  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    await chrome.tabs.create({ url, active: true });
  } else if (typeof window !== 'undefined' && window.open) {
    window.open(url, '_blank');
  }

  return { ok: true, jobId, turnCount: turns.length };
}
