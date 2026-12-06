// Inline action definitions, skill resolution, and prompt construction
import { orderedSurfaceSkills, type SurfaceOrder, type SurfaceSkillSummary } from '../shared/skills/surfaces';

export type InlineActionType =
  | 'ask'
  | 'summarize'
  | 'explain'
  | 'translate'
  | 'define'
  | 'rewrite'
  | 'remember'
  | 'youtube_summary'
  | 'find_reviews';

export const INLINE_ACTIONS: InlineActionType[] = [
  'ask',
  'summarize',
  'explain',
  'translate',
  'define',
  'rewrite',
  'remember',
];

export function buildPrompt(action: string, text: string): string {
  const cleanText = (text || '').trim();
  switch (action) {
    case 'ask':
      return `Tell me more about: "${cleanText}"`;
    case 'summarize':
      return `Summarize this:\n\n${cleanText}`;
    case 'explain':
      return `Explain this:\n\n${cleanText}`;
    case 'translate':
      return `Translate this into English (if it's already English, translate into Arabic). Reply with only the translation:\n\n${cleanText}`;
    case 'define':
      return `Define this briefly — part of speech, meaning, and one example sentence:\n\n${cleanText}`;
    case 'rewrite':
      return `Rewrite this to be clearer:\n\n${cleanText}`;
    case 'find_reviews':
      return `Search the web for reviews and the best current price/deals for:\n\n${cleanText}`;
    default:
      return `${action}:\n\n${cleanText}`;
  }
}

/** Site-aware contextual inline actions. */
export function siteActions(url: string): InlineActionType[] {
  const extra: InlineActionType[] = [];
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (/^youtube\.com$|^m\.youtube\.com$/.test(host)) {
      extra.push('youtube_summary');
    }
    if (/amazon\.|ebay\.|aliexpress\.|noon\.com|souq\.|etsy\.|walmart\.|bestbuy\./.test(host)) {
      extra.push('find_reviews');
    }
  } catch {
    // malformed URL — no extras
  }
  return extra;
}

export function resolveInlineSkillActions<T extends SurfaceSkillSummary>(
  skills: T[],
  order: SurfaceOrder,
  tabUrl?: string,
): T[] {
  return orderedSurfaceSkills(skills, 'inline', order, tabUrl);
}
