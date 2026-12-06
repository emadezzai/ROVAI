// "What next?" chips above the composer.
//
// A short, cheap, non-streaming call: the fast model reads the last few turns
// plus what page the user is on and proposes four concrete next steps. Kept in
// shared/ so the prompt and the parsing are testable without chrome.*.

import type { LanguageModel } from 'ai';
import { complete } from './complete';

export interface Followup {
  /** Short chip caption (2-5 words). */
  label: string;
  /** The message actually sent when the chip is clicked. */
  prompt: string;
}

export interface FollowupRequest {
  /** Test seam: a pre-resolved model. Normally the Fast slot's provider is used. */
  languageModel?: LanguageModel;
  locale?: 'ar' | 'en';
  pageTitle?: string;
  pageUrl?: string;
  pageExcerpt?: string;
  turns: Array<{ role: string; content: string }>;
  signal?: AbortSignal;
}

export const FOLLOWUP_COUNT = 4;
const MAX_LABEL = 42;
const MAX_PROMPT = 220;

export function buildFollowupPrompt(req: Omit<FollowupRequest, 'apiKey'>): string {
  const locale = req.locale === 'en' ? 'en' : 'ar';
  const language = locale === 'ar' ? 'Arabic (Egyptian, natural and short)' : 'English';

  const conversation = (req.turns || [])
    .filter((t) => (t.role === 'user' || t.role === 'assistant') && t.content?.trim())
    .slice(-6)
    .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content.trim().slice(0, 1200)}`)
    .join('\n\n');

  const page = [
    req.pageTitle ? `Title: ${req.pageTitle}` : '',
    req.pageUrl ? `URL: ${req.pageUrl}` : '',
    req.pageExcerpt ? `Excerpt: ${req.pageExcerpt.slice(0, 1500)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    `Propose exactly ${FOLLOWUP_COUNT} next steps the user is likely to want right now.`,
    '',
    'Rules:',
    `- Write in ${language}.`,
    '- Each step must be specific to THIS conversation and THIS page — no generic filler.',
    '- Do not repeat something the assistant already answered.',
    '- "label" is a chip caption: 2-5 words, no trailing punctuation.',
    '- "prompt" is the full message sent when the chip is clicked, phrased as the user.',
    '- Mix kinds: dig deeper, verify, act on the page, or produce something (export, table, plan).',
    '',
    page ? `Open page:\n${page}` : 'Open page: (none)',
    '',
    conversation ? `Conversation so far:\n${conversation}` : 'Conversation so far: (just opened)',
    '',
    'Answer with JSON only, no prose, no code fence:',
    '{"suggestions":[{"label":"...","prompt":"..."}]}',
  ].join('\n');
}

/** Tolerant parser: models like to wrap JSON in prose or a code fence. */
export function parseFollowups(raw: string): Followup[] {
  if (!raw) return [];
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) return [];
    try {
      data = JSON.parse(text.slice(start, end + 1));
    } catch {
      return [];
    }
  }

  const list = Array.isArray(data)
    ? data
    : Array.isArray((data as { suggestions?: unknown })?.suggestions)
      ? (data as { suggestions: unknown[] }).suggestions
      : [];

  const out: Followup[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { label?: unknown; prompt?: unknown; text?: unknown };
    const label = String(entry.label ?? entry.text ?? '').trim().replace(/[.،,؛;:]+$/, '');
    const prompt = String(entry.prompt ?? entry.text ?? entry.label ?? '').trim();
    if (!label || !prompt) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: label.slice(0, MAX_LABEL), prompt: prompt.slice(0, MAX_PROMPT) });
    if (out.length === FOLLOWUP_COUNT) break;
  }
  return out;
}

export async function generateFollowups(req: FollowupRequest): Promise<Followup[]> {
  const { text } = await complete({
    slot: 'fast',
    languageModel: req.languageModel,
    maxTokens: 700,
    temperature: 0.8,
    messages: [{ role: 'user', content: buildFollowupPrompt(req) }],
    signal: req.signal,
  });

  return parseFollowups(text.trim());
}
