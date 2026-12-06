// Obsidian-style callouts: `> [!type] Optional title` inside blockquotes.
// Types and colors mirror https://obsidian.md/help/callouts. Callouts are
// collapsed by default in the sidecar; `+` after the marker opens one and `-`
// explicitly keeps it closed.

const CALLOUT_HEADER = /^ {0,3}>[ \t]*\[!([A-Za-z]+)\]([+-])?[ \t]*(.*)$/;
const QUOTE_LINE = /^ {0,3}>[ \t]?/;

const ALIASES: Record<string, string> = {
  note: 'note',
  abstract: 'abstract',
  summary: 'abstract',
  tldr: 'abstract',
  info: 'info',
  todo: 'todo',
  tip: 'tip',
  hint: 'tip',
  important: 'tip',
  success: 'success',
  check: 'success',
  done: 'success',
  question: 'question',
  help: 'question',
  faq: 'question',
  warning: 'warning',
  caution: 'warning',
  attention: 'warning',
  failure: 'failure',
  fail: 'failure',
  missing: 'failure',
  danger: 'danger',
  error: 'danger',
  bug: 'bug',
  example: 'example',
  quote: 'quote',
  cite: 'quote',
};

const PRETTY_NAMES: Record<string, string> = { tldr: 'TL;DR', faq: 'FAQ' };

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICONS: Record<string, string> = {
  note: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  abstract: svg(
    '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  ),
  info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  todo: svg('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'),
  tip: svg(
    '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  ),
  success: svg('<path d="M20 6 9 17l-5-5"/>'),
  question: svg(
    '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  ),
  warning: svg(
    '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  ),
  failure: svg('<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>'),
  danger: svg('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'),
  bug: svg(
    '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
  ),
  example: svg(
    '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  ),
  quote: svg(
    '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
  ),
};

const CHEVRON = svg('<path d="m6 9 6 6 6-6"/>');

function prettyName(rawType: string, canonical: string): string {
  const key = rawType.toLowerCase();
  return PRETTY_NAMES[key] ?? canonical.charAt(0).toUpperCase() + canonical.slice(1);
}

function buildCallout(
  rawType: string,
  fold: string | undefined,
  rawTitle: string,
  bodyMd: string,
  renderInner: (md: string) => string,
  renderInline: (md: string) => string,
): string {
  const canonical = ALIASES[rawType.toLowerCase()] ?? 'note';
  const icon = ICONS[canonical] ?? ICONS.note;
  const title = rawTitle.trim() ? renderInline(rawTitle.trim()) : prettyName(rawType, canonical);
  const body = bodyMd.trim() ? `<div class="callout-content">${renderInner(bodyMd)}</div>` : '';

  // Callouts are open/expanded by default so summaries and lessons are directly
  // readable ("مفرودة عادي"). '-' explicitly keeps a callout closed.
  const isOpen = fold !== '-';
  const open = isOpen ? ' open' : '';
  return (
    `<details class="callout callout-foldable" data-callout="${canonical}"${open}>` +
    `<summary class="callout-title"><span class="callout-icon">${icon}</span>` +
    `<span class="callout-title-inner">${title}</span>` +
    `<span class="callout-fold">${CHEVRON}</span></summary>${body}</details>`
  );
}

/**
 * Rewrites Obsidian callout blockquotes in `md` into styled HTML blocks before
 * markdown parsing. `renderInner` must return sanitized HTML for the callout
 * body (recursion covers nested `>>` callouts); `renderInline` renders the
 * optional title. Output is re-sanitized downstream, so nothing is escaped here.
 */
export function transformCallouts(
  md: string,
  renderInner: (md: string) => string,
  renderInline: (md: string) => string,
): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = CALLOUT_HEADER.exec(lines[i]);
    // Only a header on the FIRST line of a quote block opens a callout — a
    // [!type] line inside an existing blockquote stays plain text (Obsidian rule).
    const midQuote = m !== null && i > 0 && QUOTE_LINE.test(lines[i - 1]);
    if (!m || midQuote) {
      out.push(lines[i]);
      i++;
      continue;
    }
    const inner: string[] = [];
    let j = i + 1;
    while (j < lines.length && QUOTE_LINE.test(lines[j])) {
      inner.push(lines[j].replace(QUOTE_LINE, ''));
      j++;
    }
    out.push(buildCallout(m[1], m[2], m[3], inner.join('\n'), renderInner, renderInline));
    i = j;
  }
  return out.join('\n');
}
