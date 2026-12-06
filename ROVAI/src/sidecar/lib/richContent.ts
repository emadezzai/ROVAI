import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { MediaItem } from '../state/types';
import { markActionableSteps } from './actionableSteps';
import { parseQuizBlock, type QuizQuestion } from './quizParser';
import { transformCallouts } from './callouts';

export type ContentSegment =
  | { kind: 'md'; html: string }
  | { kind: 'image'; src: string; n: string }
  | { kind: 'video'; src: string; poster?: string; n: string }
  | { kind: 'embed'; src: string; title?: string; n: string }
  | { kind: 'mermaid'; code: string }
  | { kind: 'quiz'; questions: QuizQuestion[] };

import { detectTextDirection, postProcessBidiHtml } from './bidi';

// Tolerant: matches [[img:1]], [img:1], [image 1], [figure-2], [[video:3]] …
const SHOT_TOKEN = /\[\[?\s*(?:img|image|shot|screenshot|figure|fig|photo|pic|video|vid|media)\s*[:\-–—\s]\s*(\d+)\s*\]\]?/gi;

// Combined scanner: matches ```mermaid ... ```, ```quiz ... ```, or [[img:N]] tokens
const SPECIAL_BLOCK_REGEX =
  /(?:```(mermaid|quiz)\s*([\s\S]*?)```)|(?:\[\[?\s*(?:img|image|shot|screenshot|figure|fig|photo|pic|video|vid|media)\s*[:\-–—\s]\s*(\d+)\s*\]\]?)/gi;

/** Collapse fenced code/command blocks while keeping their marked HTML intact. */
function collapseCodeBlocks(html: string): string {
  return html.replace(/<pre>(<code(?: class="language-([^"]+)")?>[\s\S]*?<\/code>)<\/pre>/gi, (_match, code, language = '') => {
    const safeLanguage = String(language).replace(/[^a-z0-9_-]/gi, '');
    const normalized = safeLanguage.toLowerCase();
    const isCommand = /^(bash|sh|shell|zsh|fish|cmd|powershell|ps|terminal|console)$/.test(normalized);
    const label = isCommand ? 'عرض الأوامر' : 'عرض الكود';
    return `<details class="collapsed-code" open><summary><span class="collapsed-code-icon">▸</span><span>${label}</span>${safeLanguage ? `<code class="collapsed-code-language">${safeLanguage}</code>` : ''}</summary><pre>${code}</pre></details>`;
  });
}

function mdToHtml(md: string): string {
  const trimmed = md.trim();
  if (!trimmed) return '';
  try {
    const withCallouts = transformCallouts(
      trimmed,
      (inner) => mdToHtml(inner),
      (inline) => marked.parseInline(inline) as string,
    );
    const rawHtml = collapseCodeBlocks(marked.parse(withCallouts, { async: false, breaks: true }) as string);
    const isRtl = detectTextDirection(trimmed) === 'rtl';
    const sanitized = DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ['dir'],
    });
    const bidiProcessed = postProcessBidiHtml(sanitized, isRtl).replace(
      /<table\b[\s\S]*?<\/table>/gi,
      (tableHtml) => `<div class="table-wrap">${tableHtml}</div>`,
    );
    // Marking runs after sanitising, so the attributes we add cannot be forged
    // by the model's own output.
    return markActionableSteps(bidiProcessed);
  } catch {
    return trimmed;
  }
}

/**
 * Splits assistant text on [[img:N]] / [[video:N]] tokens, ```mermaid ... ```, and
 * ```quiz ... ``` blocks, turning each into dedicated rich segments and everything
 * else into sanitized markdown.
 */
export function splitRichContent(
  content: string,
  screenshots?: Record<string, string>,
  media?: Record<string, MediaItem>,
): ContentSegment[] {
  const shots = screenshots || {};
  const vids = media || {};
  const segments: ContentSegment[] = [];

  let lastIndex = 0;
  for (const match of content.matchAll(SPECIAL_BLOCK_REGEX)) {
    const start = match.index ?? 0;
    const before = content.slice(lastIndex, start);
    if (before.trim()) segments.push({ kind: 'md', html: mdToHtml(before) });

    const blockType = match[1]?.toLowerCase();
    const blockBody = match[2];
    const shotN = match[3];

    if (blockType === 'mermaid' && blockBody !== undefined) {
      if (blockBody.trim()) {
        segments.push({ kind: 'mermaid', code: blockBody.trim() });
      }
    } else if (blockType === 'quiz' && blockBody !== undefined) {
      const questions = parseQuizBlock(blockBody);
      if (questions.length > 0) {
        segments.push({ kind: 'quiz', questions });
      } else if (blockBody.trim()) {
        segments.push({ kind: 'md', html: mdToHtml('```\n' + blockBody.trim() + '\n```') });
      }
    } else if (shotN) {
      const vid = vids[shotN];
      if (vid) {
        segments.push(
          vid.kind === 'video'
            ? { kind: 'video', src: vid.src, poster: vid.poster, n: shotN }
            : { kind: 'embed', src: vid.src, title: vid.title, n: shotN },
        );
      } else if (shots[shotN]) {
        // Only render images the model explicitly placed.
        segments.push({ kind: 'image', src: shots[shotN], n: shotN });
      }
    }

    lastIndex = start + match[0].length;
  }

  const tail = content.slice(lastIndex);
  if (tail.trim()) segments.push({ kind: 'md', html: mdToHtml(tail) });

  if (segments.length === 0 && content.trim()) {
    segments.push({ kind: 'md', html: mdToHtml(content) });
  }
  return segments;
}

/** Strip the tokens for the plain-text streaming view. */
export function stripShotTokens(content: string): string {
  return content.replace(SHOT_TOKEN, '').replace(/\n{3,}/g, '\n\n');
}

/**
 * Render a message's text + media to clipboard payloads so "Copy" carries the
 * images/videos, not just tokens.
 */
export function contentToClipboard(
  content: string,
  screenshots?: Record<string, string>,
  media?: Record<string, MediaItem>,
): { text: string; html: string } {
  const shots = screenshots || {};
  const vids = media || {};
  const textOut = content.replace(SHOT_TOKEN, (_m, n: string) => {
    if (vids[n]) return `\n${vids[n].title || 'Video'}: ${vids[n].src}\n`;
    if (shots[n]) return `\n![figure ${n}](${shots[n]})\n`;
    return '';
  });
  let html: string;
  try {
    html = marked.parse(
      content.replace(SHOT_TOKEN, (_m, n: string) => {
        if (vids[n]) return `\n\n<p><a href="${vids[n].src}">${vids[n].title || 'Video'}</a></p>\n\n`;
        if (shots[n]) return `\n\n<p><img src="${shots[n]}" alt="figure ${n}" /></p>\n\n`;
        return '';
      }),
      { async: false, breaks: true },
    ) as string;
  } catch {
    html = textOut;
  }
  return { text: textOut, html };
}
