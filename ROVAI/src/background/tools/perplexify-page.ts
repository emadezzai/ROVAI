// perplexify_page — rewrite the current page's text in a simpler register.
// Same extract → LLM → apply flow as page translation, but keeps layout/lang
// and supports restore (originals kept in module memory per tab).

import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { complete } from '../../shared/llm/complete';
import { getLLMConfig } from '../llm/config';
import { MAX_TOKENS } from '../../shared/llm/config';

const MAX_CHARS_PER_CHUNK = 4000;

// Originals per tab so 'restore' can undo the rewrite.
const originalsByTab = new Map<number, string[]>();

export const REGISTERS = {
  simple: 'simple, clear English — short sentences, everyday words',
  child: 'language a curious 10-year-old understands — very short, friendly',
  egyptian: 'natural Egyptian colloquial Arabic (عامية مصرية), casual and friendly',
} as const;

export type PerplexifyRegister = keyof typeof REGISTERS;

export function perplexifySystemPrompt(register: PerplexifyRegister): string {
  const rtl = register === 'egyptian';
  return `You rewrite web page text. I send a JSON array of strings; return a JSON array of the same length and order, each string rewritten in ${REGISTERS[register]}.

Rules:
- Output MUST be a valid JSON array of strings only — no markdown, no commentary.
- Keep numbers, URLs, code, and proper names unchanged.
- Preserve the meaning; only change how it's expressed.
- If the input has N strings, output exactly N strings.${rtl ? '\n- Write in Arabic script (RTL).' : ''}`;
}

// Injected into the page — collect visible text nodes.
function extractFromPage(): string[] {
  const skipped = new Set(['script', 'style', 'noscript', 'iframe', 'code', 'pre', 'svg', 'canvas']);
  const texts: string[] = [];
  if (!document.body) return texts;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = (node as Text).parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (skipped.has(parent.tagName.toLowerCase())) return NodeFilter.FILTER_REJECT;
      const text = (node.textContent || '').trim();
      return text.length < 2 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let current: Node | null;
  while ((current = walker.nextNode())) texts.push(current.textContent || '');
  return texts;
}

// Injected — replace a slice of text nodes; optionally flip to RTL.
function applyToPage(texts: string[], offset: number, rtl: boolean): { applied: number } {
  const skipped = new Set(['script', 'style', 'noscript', 'iframe', 'code', 'pre', 'svg', 'canvas']);
  if (!document.body) return { applied: 0 };
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = (node as Text).parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (skipped.has(parent.tagName.toLowerCase())) return NodeFilter.FILTER_REJECT;
      const text = (node.textContent || '').trim();
      return text.length < 2 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let current: Node | null;
  while ((current = walker.nextNode())) nodes.push(current as Text);

  let applied = 0;
  const limit = Math.min(texts.length, nodes.length - offset);
  for (let i = 0; i < limit; i++) {
    const node = nodes[offset + i];
    if (node?.parentElement) {
      node.textContent = texts[i];
      applied++;
    }
  }
  if (rtl) {
    document.documentElement.setAttribute('dir', 'rtl');
    document.body?.setAttribute('dir', 'rtl');
  }
  return { applied };
}

function parseArray(raw: string, batch: string[]): string[] {
  const first = raw.indexOf('[');
  const last = raw.lastIndexOf(']');
  try {
    const parsed: unknown = JSON.parse(first !== -1 && last > first ? raw.slice(first, last + 1) : raw);
    if (!Array.isArray(parsed)) return [...batch];
    const out = parsed.map((x) => (typeof x === 'string' ? x : String(x)));
    while (out.length < batch.length) out.push(batch[out.length]);
    return out.slice(0, batch.length);
  } catch {
    return [...batch];
  }
}

function chunkByChars(texts: string[], maxChars: number): string[][] {
  const chunks: string[][] = [];
  let cur: string[] = [];
  let chars = 0;
  for (const t of texts) {
    if (cur.length && chars + t.length > maxChars) {
      chunks.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(t);
    chars += t.length;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

export async function perplexifyHandler(
  args: { register?: string; action?: string; tabId?: number },
  ctx: ToolContext,
): Promise<unknown> {
  const register: PerplexifyRegister =
    args?.register && args.register in REGISTERS ? (args.register as PerplexifyRegister) : 'simple';
  const action = args?.action || 'rewrite';

  const tabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!tabId) return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab') };
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return { ok: true, simulated: true };
  }

  if (action === 'restore') {
    const originals = originalsByTab.get(tabId);
    if (!originals) return { ok: false, error: 'No rewritten page to restore' };
    await chrome.scripting.executeScript({
      target: { tabId },
      func: applyToPage,
      args: [originals, 0, register === 'egyptian'],
    });
    originalsByTab.delete(tabId);
    return { ok: true, restored: true };
  }

  const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: extractFromPage });
  const texts = (injection?.result as string[] | undefined) ?? [];
  if (!texts.length) return { ok: false, error: 'No text found on page' };

  originalsByTab.set(tabId, texts);

  const config = await getLLMConfig();
  if (!config.configured) {
    return { ok: false, error: 'No AI provider configured' };
  }

  const rtl = register === 'egyptian';
  const chunks = chunkByChars(texts, MAX_CHARS_PER_CHUNK);
  let applied = 0;

  for (let i = 0; i < chunks.length; i++) {
    const batch = chunks[i];
    const offset = chunks.slice(0, i).reduce((n, c) => n + c.length, 0);
    try {
      const res = await complete({
        slot: 'chat',
        maxTokens: MAX_TOKENS,
        system: perplexifySystemPrompt(register),
        messages: [{ role: 'user', content: JSON.stringify(batch) }],
      });
      const rewritten = res.text ? parseArray(res.text, batch) : batch;
      const [r] = await chrome.scripting.executeScript({
        target: { tabId },
        func: applyToPage,
        args: [rewritten, offset, rtl],
      });
      applied += (r?.result as { applied?: number } | undefined)?.applied ?? 0;
    } catch (err) {
      ctx.log('warn', `perplexify chunk ${i} failed`, err);
    }
  }

  return { ok: true, applied, register, nodes: texts.length };
}

register('perplexify_page', {
  description:
    'Rewrite the visible text of the current page in a simpler register ' +
    '(simple / child / Egyptian Arabic). Supports action:"restore" to undo.',
  input_schema: {
    type: 'object' as const,
    properties: {
      register: { type: 'string', enum: ['simple', 'child', 'egyptian'], default: 'simple' },
      action: { type: 'string', enum: ['rewrite', 'restore'], default: 'rewrite' },
      tabId: { type: 'number' },
    },
  },
}, perplexifyHandler);
