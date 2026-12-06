import type { Kind } from './types';

export interface ModelInfo {
  id: string;
  kind: Kind;
}

/**
 * Provider model lists rarely say what a model is for, so guess from the id. Only used to sort a fetched
 * list into slots (chat vs image vs speech …); the user can always type any model id.
 */
export function classifyModel(id: string): Kind {
  const s = id.toLowerCase();
  if (/embed|text-embedding|bge-|e5-|gte-/.test(s)) return 'embedding';
  if (/rerank/.test(s)) return 'reranking';
  if (/whisper|transcri|speech-to-text|\bstt\b|nova-\d|scribe|asr/.test(s)) return 'transcription';
  if (/\btts\b|text-to-speech|tts-|-tts|speech-\d|speech-0|voice|aura|sonic|eleven_/.test(s)) return 'speech';
  if (/dall-e|gpt-image|chatgpt-image|image-0|imagen|flux|stable-diffusion|sdxl|sd3|recraft|ideogram|nano-banana|-image-|image-preview/.test(s)) return 'image';
  if (/video|veo|sora|kling|hailuo|-t2v|-i2v/.test(s)) return 'video';
  return 'language';
}

export function toModelInfos(ids: string[]): ModelInfo[] {
  return [...new Set(ids)].sort().map((id) => ({ id, kind: classifyModel(id) }));
}

const UNSTABLE = /preview|exp|legacy|deprecated|-\d{4}-\d{2}-\d{2}$|:free$|:batch$|:thinking$|:extended$|:online$|-beta|-alpha/i;
// Balanced, widely available chat models first; an unknown provider just gets its first stable model.
const CHAT_PREFERENCE = [/claude-sonnet/, /gpt-5(?!.*(mini|nano|pro|codex|chat))/, /gpt-4\.1(?!.*(mini|nano))/, /gemini-[\d.]+-pro/, /deepseek.*(chat|v\d)/, /qwen.*(plus|max|\d+b)/, /llama.*(70b|maverick)/, /mistral-(large|medium)/, /grok-\d/];
const FAST_PREFERENCE = [/haiku/, /flash(?!.*(image|thinking))/, /gpt-5.*(mini|nano)/, /gpt-4\.1.*(mini|nano)/, /\bmini\b|nano|lite|instant|small|turbo/];

/** A good default model of a kind: stable, mainstream, not a preview or a billing variant. */
export function pickDefault(models: ModelInfo[], kind: Kind): string | undefined {
  const of = models.filter((m) => m.kind === kind);
  const stable = of.filter((m) => !UNSTABLE.test(m.id));
  const pool = stable.length ? stable : of;
  if (kind === 'language') {
    for (const re of CHAT_PREFERENCE) {
      const hit = pool.find((m) => re.test(m.id.toLowerCase()));
      if (hit) return hit.id;
    }
  }
  return pool[0]?.id;
}

/** A cheaper, faster language model for quick helpers; undefined when nothing looks small. */
export function pickFast(models: ModelInfo[]): string | undefined {
  const pool = models.filter((m) => m.kind === 'language' && !UNSTABLE.test(m.id));
  for (const re of FAST_PREFERENCE) {
    const hit = pool.find((m) => re.test(m.id.toLowerCase()));
    if (hit) return hit.id;
  }
  return undefined;
}
