import { generateImage, generateSpeech, transcribe } from 'ai';
import type { ImageModel, SpeechModel, TranscriptionModel } from 'ai';
import { resolveSlot } from './slots';
import type { Slot } from '../../../shared/providers/types';

async function need(slot: Slot, what: string) {
  const r = await resolveSlot(slot);
  if (!r) throw new Error(`No provider is set up for ${what}. Open Settings → Providers and choose one.`);
  return r;
}

export async function makeImage(prompt: string, aspectRatio: `${number}:${number}`) {
  const r = await need('image', 'image generation');
  const res = await generateImage({
    model: r.model as ImageModel,
    prompt,
    aspectRatio,
    maxRetries: 0,
    ...(r.choice.providerOptions ? { providerOptions: r.choice.providerOptions as never } : {}),
  });
  return { base64: res.image.base64, mediaType: res.image.mediaType || 'image/png', modelId: r.modelId, providerId: r.providerId };
}

export interface SpeakOptions {
  /** Voice id as the speech provider names it (MiniMax voice id, OpenAI "alloy", …). */
  voice?: string;
  speed?: number;
  signal?: AbortSignal;
}

export async function speakText(text: string, opts: SpeakOptions = {}): Promise<Uint8Array> {
  const r = await need('speech', 'speech');
  const res = await generateSpeech({
    model: r.model as SpeechModel,
    text,
    ...(opts.voice ? { voice: opts.voice } : {}),
    ...(opts.speed ? { speed: opts.speed } : {}),
    abortSignal: opts.signal,
    maxRetries: 0,
    ...(r.choice.providerOptions ? { providerOptions: r.choice.providerOptions as never } : {}),
  });
  return res.audio.uint8Array;
}

/** Which voice setting applies to the speech provider currently in the Speech slot. */
export async function speechProviderId(): Promise<string | null> {
  return (await resolveSlot('speech'))?.providerId ?? null;
}

export async function transcribeAudio(audio: Uint8Array | string, signal?: AbortSignal): Promise<string> {
  const r = await need('transcription', 'transcription');
  const res = await transcribe({
    model: r.model as TranscriptionModel,
    audio,
    abortSignal: signal,
    maxRetries: 0,
    ...(r.choice.providerOptions ? { providerOptions: r.choice.providerOptions as never } : {}),
  });
  return res.text;
}
