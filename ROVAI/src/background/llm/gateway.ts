import { complete } from '../../shared/llm/complete';
import { MAX_TOKENS } from '../../shared/llm/config';
import { getLLMConfig } from './config';
import type { Suggestion } from '../../shared/types/study';

export type GatewayErrorCode = 'no-key' | 'auth' | 'rate' | 'network' | 'invalid-payload';

export type GatewayResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: GatewayErrorCode; message: string };

const MAX_PAGE_TEXT = 4000;
const MAX_SELECTION = 1500;
const MAX_CHARS_PER_CHUNK = 4000;

const SUGGEST_SYSTEM_PROMPT = `You are a quick-suggestion engine for an AI browser sidecar.

Given the active page title, URL, a body snippet of the page, and any text the user has selected on the page, generate 3-4 one-click question suggestions that feel specific to THIS page and selection, not generic boilerplate.

Rules:
- Respond in the user's language only (Arabic if locale is "ar", English if "en").
- Return ONLY a single JSON object, no markdown, no explanation. Shape:
  {"suggestions":[{"label":"short label 2-5 words","prompt":"full question to send","icon":"arrow"}]}
- The "icon" field must be one of these exact strings: doc, spark, search, play, code, compass, scale, arrow.
- The "label" must be very short (2-5 words) and fit on a small button.
- The "prompt" must be the actual question sent to the AI.
- Avoid generic "summarize this" unless the page specifically needs it. Use the page title, content, and selected text to make the suggestions relevant.
- If the user has selected text, at least one suggestion must explicitly reference the selection.
- If there is no selected text, base suggestions entirely on the page title and content.`;

const TRANSLATE_SYSTEM_PROMPT = `You are a page translator. I will send a JSON array of English text strings from a web page. Return a single JSON array of the same length and order, where each string is a natural Egyptian Arabic colloquial (عامية مصرية) translation. Do not translate literally; preserve the meaning.

Rules:
- Output MUST be a valid JSON array of strings only. Example: ["الترجمة الأولى", "الترجمة الثانية"]
- Do not add explanations, markdown, comments, or anything outside the array.
- Keep numbers, brand names, URLs, and code snippets unchanged.
- Write in Arabic script (RTL).
- If the input has N strings, the output must have exactly N strings.`;

export function toGatewayError(err: unknown): { ok: false; code: GatewayErrorCode; message: string } {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode: unknown }).statusCode)
        : undefined;

  if (status === 401 || status === 403) {
    return { ok: false, code: 'auth', message: 'Key rejected' };
  }
  if (status === 429) {
    return { ok: false, code: 'rate', message: 'Too many requests, try again shortly' };
  }
  if (err instanceof TypeError) {
    return { ok: false, code: 'network', message: "Can't reach the AI service" };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b401\b|\b403\b|unauthorized|forbidden|authentication/i.test(msg)) {
    return { ok: false, code: 'auth', message: 'Key rejected' };
  }
  if (/\b429\b|rate.?limit/i.test(msg)) {
    return { ok: false, code: 'rate', message: 'Too many requests, try again shortly' };
  }
  return { ok: false, code: 'network', message: "Can't reach the AI service" };
}

export interface SuggestPageContext {
  locale: 'ar' | 'en';
  title?: string;
  url?: string;
  text?: string;
  selection?: string;
}

export function parseSuggestionsResponse(rawText: string): Suggestion[] {
  const text = rawText.trim();
  const codeBlock = text.match(/```json\s*([\s\S]*?)\s*```/);
  const jsonText = codeBlock ? codeBlock[1].trim() : text.match(/\{[\s\S]*\}/)?.[0] ?? text;

  const parsed = JSON.parse(jsonText) as { suggestions?: unknown };
  if (!Array.isArray(parsed.suggestions)) {
    throw new Error('Invalid response shape');
  }

  return parsed.suggestions.slice(0, 4).map((s: Record<string, unknown>) => ({
    icon: typeof s.icon === 'string' ? s.icon : 'arrow',
    label: typeof s.label === 'string' ? s.label : 'Ask',
    prompt: typeof s.prompt === 'string' ? s.prompt : String(s.label || ''),
  }));
}

export async function suggestPage(ctx: SuggestPageContext): Promise<GatewayResult<Suggestion[]>> {
  const config = await getLLMConfig();
  if (!config.configured) {
    return { ok: false, code: 'no-key', message: 'Add a provider in Settings' };
  }

  const pageText = (ctx.text || '').slice(0, MAX_PAGE_TEXT);
  const selection = (ctx.selection || '').slice(0, MAX_SELECTION);

  const userContent = [
    `Locale: ${ctx.locale}`,
    `Page title: ${ctx.title || 'N/A'}`,
    `URL: ${ctx.url || 'N/A'}`,
    `Selected text: ${selection || 'None'}`,
    `Page body snippet:\n${pageText}`,
  ].join('\n\n');

  try {
    const res = await complete({
      slot: 'fast',
      maxTokens: 500,
      system: SUGGEST_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userContent }],
    });
    if (!res.text) {
      return { ok: false, code: 'network', message: 'Empty model response' };
    }
    return { ok: true, data: parseSuggestionsResponse(res.text) };
  } catch (err) {
    return toGatewayError(err);
  }
}

function extractFromPage(): string[] {
  const skipped = new Set(['script', 'style', 'noscript', 'iframe', 'code', 'pre', 'svg', 'canvas']);
  const texts: string[] = [];
  if (!document.body) return texts;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (skipped.has(parent.tagName.toLowerCase())) return NodeFilter.FILTER_REJECT;
      const text = (node.textContent || '').trim();
      return text.length < 2 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let current: Node | null;
  while ((current = walker.nextNode())) {
    texts.push(current.textContent || '');
  }
  return texts;
}

function applyToPage(translations: string[], offset = 0): { applied: number; offset: number } {
  const skipped = new Set(['script', 'style', 'noscript', 'iframe', 'code', 'pre', 'svg', 'canvas']);
  if (!document.body) return { applied: 0, offset };
  const nodes: Node[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (skipped.has(parent.tagName.toLowerCase())) return NodeFilter.FILTER_REJECT;
      const text = (node.textContent || '').trim();
      return text.length < 2 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let current: Node | null;
  while ((current = walker.nextNode())) nodes.push(current);

  let applied = 0;
  const limit = Math.min(translations.length, nodes.length - offset);
  for (let i = 0; i < limit; i++) {
    const node = nodes[offset + i];
    if (node && node.parentElement) {
      node.textContent = translations[i];
      applied++;
    }
  }

  document.documentElement.setAttribute('dir', 'rtl');
  document.documentElement.setAttribute('lang', 'ar');
  if (document.body) document.body.setAttribute('dir', 'rtl');

  return { applied, offset };
}

export function splitIntoCharChunks(texts: string[], maxChars: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentChars = 0;

  for (const text of texts) {
    const textChars = text.length;
    if (current.length > 0 && currentChars + textChars > maxChars) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(text);
    currentChars += textChars;
  }

  if (current.length) chunks.push(current);
  return chunks;
}

export function parseTranslations(raw: string, batch: string[]): string[] {
  const text = raw.trim();
  const first = text.indexOf('[');
  const last = text.lastIndexOf(']');
  const jsonText = first !== -1 && last > first ? text.slice(first, last + 1) : text;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [...batch];
  }

  if (!Array.isArray(parsed)) return [...batch];
  const result = parsed.map((item) => (typeof item === 'string' ? item : String(item)));
  while (result.length < batch.length) {
    result.push(batch[result.length]);
  }
  return result.slice(0, batch.length);
}

export async function translatePage(
  tabId: number,
  signal?: AbortSignal,
): Promise<GatewayResult<{ translated: number }>> {
  const config = await getLLMConfig();
  if (!config.configured) {
    return { ok: false, code: 'no-key', message: 'Add a provider in Settings' };
  }

  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab?.url?.startsWith('chrome://') || tab?.url?.startsWith('chrome-extension://')) {
    return { ok: false, code: 'invalid-payload', message: 'Cannot translate this page' };
  }

  const [injection] = (await chrome.scripting.executeScript({
    target: { tabId },
    func: extractFromPage,
  })) as Array<{ result?: string[] }>;

  const texts = injection?.result;
  if (!Array.isArray(texts) || texts.length === 0) {
    return { ok: false, code: 'invalid-payload', message: 'Could not extract page text' };
  }

  const chunks = splitIntoCharChunks(texts, MAX_CHARS_PER_CHUNK);
  let translated = 0;

  try {
    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) break;
      const batch = chunks[i];
      const res = await complete({
        slot: 'chat',
        maxTokens: MAX_TOKENS,
        system: TRANSLATE_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: JSON.stringify(batch) }],
        signal,
      });

      if (signal?.aborted) break;

      const translations = res.text ? parseTranslations(res.text, batch) : batch;

      if (signal?.aborted) break;

      const offset = i === 0 ? 0 : chunks.slice(0, i).reduce((sum, c) => sum + c.length, 0);
      await chrome.scripting.executeScript({
        target: { tabId },
        func: applyToPage,
        args: [translations, offset],
      });
      translated += translations.length;
    }
    return { ok: true, data: { translated } };
  } catch (err) {
    if (signal?.aborted) {
      return { ok: true, data: { translated } };
    }
    return toGatewayError(err);
  }
}
