// A deliberately small Markdown block parser shared by every export format.
//
// The model writes ordinary Markdown; Word needs paragraphs and runs, Excel
// needs table rows. Rather than pull a full parser into the service worker we
// recognise the handful of constructs that actually show up in an answer.

export type InlineRun = { text: string; bold?: boolean; code?: boolean };

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; runs: InlineRun[] }
  | { type: 'para'; runs: InlineRun[] }
  | { type: 'bullet'; runs: InlineRun[]; ordered: boolean }
  | { type: 'quote'; runs: InlineRun[] }
  | { type: 'code'; text: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'rule' };

const BOLD_OR_CODE = /(\*\*[^*]+\*\*|`[^`]+`)/g;

/** Splits one line into bold / inline-code / plain runs. */
export function parseInline(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(BOLD_OR_CODE)) {
    const start = m.index ?? 0;
    if (start > last) runs.push({ text: text.slice(last, start) });
    const token = m[0];
    if (token.startsWith('**')) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else {
      runs.push({ text: token.slice(1, -1), code: true });
    }
    last = start + token.length;
  }
  if (last < text.length) runs.push({ text: text.slice(last) });
  return runs.length ? runs : [{ text }];
}

function isTableRow(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

function isTableDivider(line: string): boolean {
  return /^\s*\|?[\s:-]*-[\s:|-]*\|?\s*$/.test(line) && line.includes('-');
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function parseBlocks(markdown: string): Block[] {
  const lines = (markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ').trim();
    if (text) blocks.push({ type: 'para', runs: parseInline(text) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    // Fenced code block — kept verbatim.
    const fence = line.match(/^\s*```/);
    if (fence) {
      flushParagraph();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }

    // Table: a header row, a divider, then body rows.
    if (isTableRow(line) && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      flushParagraph();
      const rows: string[][] = [splitRow(line)];
      i += 2;
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      i--;
      blocks.push({ type: 'table', rows });
      continue;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flushParagraph();
      blocks.push({ type: 'rule' });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      const level = Math.min(3, heading[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, runs: parseInline(heading[2].trim()) });
      continue;
    }

    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      blocks.push({ type: 'bullet', ordered: false, runs: parseInline(bullet[1].trim()) });
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      blocks.push({ type: 'bullet', ordered: true, runs: parseInline(ordered[1].trim()) });
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      blocks.push({ type: 'quote', runs: parseInline(quote[1].trim()) });
      continue;
    }

    paragraph.push(line.trim());
  }

  flushParagraph();
  return blocks;
}

export function runsToText(runs: InlineRun[]): string {
  return runs.map((r) => r.text).join('');
}

/** Every Markdown table in the document, as plain rows. */
export function tablesOf(markdown: string): string[][][] {
  return parseBlocks(markdown)
    .filter((b): b is Extract<Block, { type: 'table' }> => b.type === 'table')
    .map((b) => b.rows);
}
