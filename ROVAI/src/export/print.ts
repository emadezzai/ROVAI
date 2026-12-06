// PDF export lands here: the tool stages {title, markdown, locale} in
// chrome.storage.session, opens this page with ?job=<id>, and we render the
// Markdown and hand the user Chrome's print dialog ("Save as PDF").
//
// Rendering in a real page (rather than building PDF bytes in the worker) is
// what makes Arabic shaping, RTL layout and images come out right.

import { marked } from 'marked';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import { printJobKey, type PrintJob } from '../shared/export/print-job';
import { isRtlText } from '../shared/export/xml';
import { parseQuizBlock } from '../sidecar/lib/quizParser';

const STRINGS = {
  ar: {
    hint: 'اختر «حفظ بصيغة PDF» في وجهة الطباعة ثم اضغط حفظ.',
    print: 'طباعة / حفظ PDF',
    missing: 'انتهت صلاحية هذا التصدير أو لم يعد متاحًا. اطلب التصدير مرة أخرى من المحادثة.',
    source: 'المصدر',
    exportedAt: 'تاريخ التصدير',
    messages: 'رسالة',
    user: 'أنت',
    assistant: 'ROVAI',
    footer: 'تم التصدير بواسطة ROVAI',
  },
  en: {
    hint: 'Pick "Save as PDF" as the destination, then press Save.',
    print: 'Print / Save as PDF',
    missing: 'This export is no longer available. Ask for the export again from the chat.',
    source: 'Source',
    exportedAt: 'Exported',
    messages: 'messages',
    user: 'You',
    assistant: 'ROVAI',
    footer: 'Exported with ROVAI',
  },
} as const;

async function loadJob(jobId: string): Promise<PrintJob | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return null;
  const key = printJobKey(jobId);
  try {
    const bag = (await chrome.storage.session.get(key)) as Record<string, PrintJob | undefined>;
    const job = bag?.[key] ?? null;
    // One-shot: the staged copy is dropped as soon as it has been rendered.
    if (job) chrome.storage.session.remove(key).catch(() => {});
    return job;
  } catch {
    return null;
  }
}

const AR_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];

/** Renders a ```quiz block like the sidecar's QuizBlock: question + options + marked answer. */
function renderQuizHtml(raw: string): string {
  const questions = parseQuizBlock(raw);
  if (!questions.length) return '';
  const items = questions
    .map((q) => {
      const opts = q.options
        .map(
          (o, i) =>
            `<div class="quiz-opt${i === q.answer ? ' correct' : ''}">` +
            `<span class="quiz-letter">${AR_LETTERS[i] ?? String(i + 1)}</span>` +
            `<span class="quiz-text">${o}</span></div>`,
        )
        .join('');
      const exp = q.explanation ? `<div class="quiz-exp">الإجابة الصحيحة موضّحة بالأخضر — ${q.explanation}</div>` : '';
      return `<div class="quiz-item"><div class="quiz-q">📝 ${q.question}</div><div class="quiz-options">${opts}</div>${exp}</div>`;
    })
    .join('');
  return `<div class="quiz-block">${items}</div>`;
}

export function renderMarkdown(markdown: string): string {
  try {
    // CourseDocumentView already sanitizes each lesson independently. Never
    // run single-lesson cleanup on the assembled course here: it would mistake
    // lesson 2's heading for a duplicate and truncate lessons 2..N.
    const preprocessed = markdown.replace(
      /```quiz\s*\n?([\s\S]*?)```/g,
      (_m, raw: string) => renderQuizHtml(raw),
    );
    return DOMPurify.sanitize(marked.parse(preprocessed, { async: false, breaks: true }) as string);
  } catch {
    return DOMPurify.sanitize(`<pre>${markdown}</pre>`);
  }
}

let mermaidReady = false;

export async function renderMermaidDiagrams(root: HTMLElement): Promise<void> {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>('pre > code.language-mermaid'));
  if (blocks.length === 0) return;
  if (!mermaidReady) {
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'strict', suppressErrorRendering: true });
    mermaidReady = true;
  }
  await Promise.all(
    blocks.map(async (code, index) => {
      const pre = code.parentElement;
      if (!pre) return;
      try {
        const id = `print-mermaid-${Date.now()}-${index}`;
        const { svg } = await mermaid.render(id, code.textContent?.trim() || '');
        const diagram = document.createElement('div');
        diagram.className = 'mermaid-diagram';
        diagram.dir = 'ltr';
        // Mermaid mindmaps use SVG <foreignObject> for every label. DOMPurify
        // removes those descendants, leaving colored boxes with no text. The
        // SVG comes from Mermaid's strict renderer (no links/scripts), matching
        // the extension's existing MermaidBlock rendering path.
        diagram.innerHTML = svg;
        pre.replaceWith(diagram);
      } catch {
        pre.classList.add('mermaid-fallback');
        pre.setAttribute('dir', 'ltr');
      }
    }),
  );
}

export function wrapLessonSections(root: HTMLElement): void {
  const doc = root.querySelector<HTMLElement>('.doc');
  if (!doc) return;
  const headings = Array.from(doc.children).filter(
    (el): el is HTMLHeadingElement => el.tagName === 'H2' && /الدرس\s+\d+\s+من\s+\d+/.test(el.textContent || ''),
  );
  headings.forEach((heading, index) => {
    const nextHeading = headings[index + 1] ?? null;
    const section = document.createElement('section');
    section.className = 'lesson-section';
    heading.before(section);
    let node: ChildNode | null = heading;
    while (node && node !== nextHeading) {
      const next: ChildNode | null = node.nextSibling;
      section.appendChild(node);
      node = next;
    }
  });
}

function formatTime(ts: number | undefined, locale: 'ar' | 'en'): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDate(ts: number | undefined, locale: 'ar' | 'en'): string {
  try {
    return new Date(ts || Date.now()).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts || Date.now()).toISOString().slice(0, 16).replace('T', ' ');
  }
}

function wrapPrintFrame(innerHtml: string): string {
  return (
    `<table class="print-frame" role="presentation">` +
    `<thead><tr><td class="print-frame-spacer" aria-hidden="true"></td></tr></thead>` +
    `<tbody><tr><td class="print-frame-cell">${innerHtml}</td></tr></tbody>` +
    `<tfoot><tr><td class="print-frame-spacer" aria-hidden="true"></td></tr></tfoot>` +
    `</table>`
  );
}

export async function renderPrintPage(root: HTMLElement, jobId: string): Promise<boolean> {
  const job = await loadJob(jobId);
  const locale: 'ar' | 'en' = job?.locale === 'en' ? 'en' : 'ar';
  const s = STRINGS[locale];

  const isConversation =
    job?.kind === 'conversation' && Array.isArray(job.turns) && job.turns.length > 0;

  if (!isConversation && !job?.markdown) {
    root.innerHTML = `<p class="doc-error" dir="auto">${s.missing}</p>`;
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    return false;
  }

  if (isConversation && job?.turns) {
    const sampleText = job.turns.map((t) => t.content).join('\n');
    const rtl = locale === 'ar' || isRtlText(sampleText);
    document.documentElement.lang = locale;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';

    const titleText = DOMPurify.sanitize(job.title || (locale === 'ar' ? 'محادثة ROVAI' : 'ROVAI Conversation'));
    const dateText = DOMPurify.sanitize(formatDate(job.exportedAt, locale));
    const countText = `${job.turns.length} ${s.messages}`;
    const urlHtml = job.url
      ? `<div class="conv-meta-url" dir="ltr">${DOMPurify.sanitize(job.url)}</div>`
      : '';

    const cardsHtml = job.turns
      .map((turn, idx) => {
        const isUser = turn.role === 'user';
        const roleLabel = isUser ? s.user : s.assistant;
        const turnRtl = isRtlText(turn.content);
        const timeStr = formatTime(turn.timestamp, locale);
        return (
          `<article class="turn-card ${isUser ? 'turn-card--user' : 'turn-card--assistant'}" data-role="${turn.role}">` +
          `<header class="turn-card-head">` +
          `<span class="turn-badge ${isUser ? 'turn-badge--user' : 'turn-badge--assistant'}">${DOMPurify.sanitize(roleLabel)}</span>` +
          `<span class="turn-meta-right">` +
          (timeStr ? `<span class="turn-time">${DOMPurify.sanitize(timeStr)}</span>` : '') +
          `<span class="turn-index">#${idx + 1}</span>` +
          `</span>` +
          `</header>` +
          `<div class="turn-card-body doc" dir="${turnRtl ? 'rtl' : 'auto'}">${renderMarkdown(turn.content)}</div>` +
          `</article>`
        );
      })
      .join('');

    root.innerHTML = wrapPrintFrame(
      `<section class="conv-export" dir="${rtl ? 'rtl' : 'ltr'}">` +
      `<header class="conv-header">` +
      `<div class="conv-header-top">` +
      `<span class="conv-brand-pill">ROVAI</span>` +
      `<span class="conv-count-pill">${DOMPurify.sanitize(countText)}</span>` +
      `</div>` +
      `<h1 class="conv-title" dir="auto">${titleText}</h1>` +
      `<div class="conv-meta-row">` +
      `<span>${DOMPurify.sanitize(s.exportedAt)}: ${dateText}</span>` +
      `</div>` +
      urlHtml +
      `</header>` +
      `<div class="conv-turns">${cardsHtml}</div>` +
      `<footer class="conv-footer">${DOMPurify.sanitize(s.footer)}</footer>` +
      `</section>`,
    );

    await renderMermaidDiagrams(root);
    return true;
  }

  const md = job!.markdown!;
  const rtl = locale === 'ar' || isRtlText(md);
  document.documentElement.lang = locale;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  const header = job?.title
    ? `<h1 class="doc-title" dir="auto">${DOMPurify.sanitize(job.title)}</h1>`
    : '';
  const meta = job?.url ? `${s.source}: ${job.url}` : '';

  root.innerHTML = wrapPrintFrame(
    header +
    (meta ? `<div class="doc-meta" dir="auto">${DOMPurify.sanitize(meta)}</div>` : '') +
    `<div class="doc" dir="${rtl ? 'rtl' : 'ltr'}">${renderMarkdown(md)}</div>`,
  );
  wrapLessonSections(root);
  await renderMermaidDiagrams(root);

  return true;
}

function mountHint(locale: 'ar' | 'en'): void {
  const s = STRINGS[locale];
  const bar = document.createElement('div');
  bar.className = 'print-hint';
  bar.dir = 'auto';
  const text = document.createElement('span');
  text.textContent = s.hint;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = s.print;
  button.addEventListener('click', () => window.print());
  bar.append(text, button);
  document.body.appendChild(bar);
}

async function main(): Promise<void> {
  const root = document.getElementById('root');
  if (!root) return;
  const jobId = new URLSearchParams(location.search).get('job') || '';
  const ok = await renderPrintPage(root, jobId);
  const locale: 'ar' | 'en' = document.documentElement.lang === 'en' ? 'en' : 'ar';
  mountHint(locale);
  if (!ok) return;
  // Let fonts and images settle before the dialog freezes the layout.
  await new Promise((resolve) => setTimeout(resolve, 350));
  try {
    await (document as Document & { fonts?: FontFaceSet }).fonts?.ready;
  } catch {
    /* fonts API unavailable */
  }
  // Empty title + zero @page margin suppress Chrome's generated title/URL/page
  // furniture; the document supplies its own professional frame instead.
  document.title = '\u200B';
  window.print();
}

if (typeof document !== 'undefined' && document.getElementById('root')) {
  main().catch(() => {});
}
