// Conversation → Markdown / spreadsheet rows.
//
// Shared by the export tool (service worker) and the print view, so it stays
// free of both chrome.* and the DOM.

import { tablesOf } from './blocks';

export interface TranscriptTurn {
  role: string;
  content: string;
  timestamp?: number;
}

export interface TranscriptMeta {
  title?: string;
  url?: string;
  exportedAt?: number;
  locale?: 'ar' | 'en';
}

const LABELS = {
  ar: { user: 'أنت', assistant: 'ROVAI', source: 'المصدر', exported: 'تاريخ التصدير', conversation: 'محادثة', role: 'الدور', message: 'الرسالة', time: 'الوقت', number: '#' },
  en: { user: 'You', assistant: 'ROVAI', source: 'Source', exported: 'Exported', conversation: 'Conversation', role: 'Role', message: 'Message', time: 'Time', number: '#' },
} as const;

export function labelsFor(locale: 'ar' | 'en' = 'ar') {
  return LABELS[locale] ?? LABELS.en;
}

function speaker(role: string, locale: 'ar' | 'en'): string {
  const l = labelsFor(locale);
  return role === 'user' ? l.user : l.assistant;
}

/** Only the turns worth exporting: real user questions and assistant answers. */
export function visibleTurns(turns: TranscriptTurn[]): TranscriptTurn[] {
  return (turns || []).filter(
    (t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content.trim().length > 0,
  );
}

export function transcriptToMarkdown(turns: TranscriptTurn[], meta: TranscriptMeta = {}): string {
  const locale = meta.locale || 'ar';
  const l = labelsFor(locale);
  const lines: string[] = [];

  lines.push(`# ${meta.title || l.conversation}`);
  if (meta.url) lines.push(`${l.source}: ${meta.url}`);
  if (meta.exportedAt) lines.push(`${l.exported}: ${new Date(meta.exportedAt).toLocaleString()}`);
  lines.push('');

  for (const turn of visibleTurns(turns)) {
    lines.push(`## ${speaker(turn.role, locale)}`);
    lines.push('');
    lines.push(turn.content.trim());
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

/**
 * Spreadsheet rows for a conversation. When the text contains Markdown tables
 * those are exported instead — asking for "this table in Excel" is the common
 * case, and a table of prose paragraphs is useless.
 */
export function transcriptToRows(
  turns: TranscriptTurn[],
  meta: TranscriptMeta = {},
): Array<Array<string>> {
  const locale = meta.locale || 'ar';
  const l = labelsFor(locale);
  const visible = visibleTurns(turns);

  const tables = tablesOf(visible.map((t) => t.content).join('\n\n'));
  if (tables.length) {
    const rows: string[][] = [];
    for (const table of tables) {
      if (rows.length) rows.push([]);
      rows.push(...table);
    }
    return rows;
  }

  const rows: string[][] = [[l.number, l.role, l.time, l.message]];
  visible.forEach((turn, i) => {
    rows.push([
      String(i + 1),
      speaker(turn.role, locale),
      turn.timestamp ? new Date(turn.timestamp).toLocaleString() : '',
      turn.content.trim(),
    ]);
  });
  return rows;
}

/** "rovai-conversation-2026-09-08.docx" */
export function suggestFileName(meta: TranscriptMeta, extension: string, now = new Date()): string {
  const base = (meta.title || 'rovai-conversation')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'rovai-conversation';
  const stamp = now.toISOString().slice(0, 10);
  return `${base} ${stamp}.${extension}`;
}
