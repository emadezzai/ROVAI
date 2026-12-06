/**
 * Bidirectional (BiDi) text utilities for Arabic and mixed RTL/LTR content.
 *
 * Rule:
 * - Official app language is English (LTR by default).
 * - Any line/block containing Arabic (even mixed with English) is RTL.
 * - English-only lines/blocks (no Arabic) are LTR.
 */

const RTL_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;

function stripNonProse(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, '')
    .replace(/https?:\/\/\S+/g, '');
}

/**
 * Detects whether text contains any RTL (Arabic/Hebrew) character.
 * Strips fenced code blocks, <pre> blocks, and URLs first so code/URLs
 * don't mislead natural language detection.
 */
export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  if (!text) return 'ltr';
  const clean = stripNonProse(text);
  return RTL_REGEX.test(clean) ? 'rtl' : 'ltr';
}

export function isRtlText(text: string): boolean {
  return detectTextDirection(text) === 'rtl';
}

function innerTextDirection(innerHtml: string): 'rtl' | 'ltr' {
  const plain = innerHtml
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&amp;|&lt;|&gt;|&quot;|&#39;/g, ' ');
  return detectTextDirection(plain);
}

/**
 * Ensures HTML elements generated from markdown carry per-element direction
 * attributes: `dir="rtl"` when the block contains any Arabic (even mixed with
 * English), and `dir="ltr"` when it is English-only.
 */
export function postProcessBidiHtml(html: string, _isDocRtl?: boolean): string {
  // Pre blocks must always be LTR
  let processed = html.replace(/<pre\b(?![^>]*\bdir=)/gi, '<pre dir="ltr"');

  // Set per-element dir on leaf/line blocks first, then list containers
  const leafTags = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'td', 'th', 'summary'];
  for (const tag of leafTags) {
    const re = new RegExp(`<${tag}\\b(?![^>]*\\bdir=)([^>]*)>([\\s\\S]*?)</${tag}>`, 'gi');
    processed = processed.replace(re, (_m, attrs, inner) => {
      const dir = innerTextDirection(inner);
      return `<${tag}${attrs} dir="${dir}">${inner}</${tag}>`;
    });
  }

  for (const listTag of ['ul', 'ol', 'table']) {
    const re = new RegExp(`<${listTag}\\b(?![^>]*\\bdir=)([^>]*)>([\\s\\S]*?)</${listTag}>`, 'gi');
    processed = processed.replace(re, (_m, attrs, inner) => {
      const dir = innerTextDirection(inner);
      return `<${listTag}${attrs} dir="${dir}">${inner}</${listTag}>`;
    });
  }

  // Isolate parenthetical Latin phrases inside RTL blocks so parentheses never flip on wrap
  processed = processed.replace(
    /(<[^>]+>)|(\([A-Za-z][A-Za-z0-9\s,./+\-:;'"!?]*\))/g,
    (_match, tag, paren) => {
      if (tag) return tag;
      return `<bdi dir="ltr">${paren}</bdi>`;
    },
  );

  return processed;
}
