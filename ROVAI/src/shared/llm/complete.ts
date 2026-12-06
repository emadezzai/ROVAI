import { generateText } from 'ai';
import type { LanguageModel } from 'ai';
import type Anthropic from '@anthropic-ai/sdk';
import { toModelMessages } from './adapter';
import { getModelResolver } from './model-resolver';

export interface CompleteParams {
  slot?: 'chat' | 'agent' | 'fast' | 'vision';
  /** Pre-resolved model (tests); otherwise the slot's provider is used. */
  languageModel?: LanguageModel;
  /** `entryId:modelId` or bare model id for the slot's provider. */
  model?: string;
  system?: string;
  messages: Anthropic.MessageParam[];
  maxTokens: number;
  temperature?: number;
  signal?: AbortSignal;
}

/** One non-streaming completion on any configured provider. Returns the visible text. */
export async function complete(p: CompleteParams): Promise<{ text: string }> {
  const resolved = p.languageModel
    ? { model: p.languageModel, providerOptions: undefined }
    : await getModelResolver()({ slot: p.slot, model: p.model });
  const res = await generateText({
    model: resolved.model,
    ...(p.system ? { system: p.system } : {}),
    messages: toModelMessages(p.messages),
    maxOutputTokens: p.maxTokens,
    ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
    ...(resolved.providerOptions ? { providerOptions: resolved.providerOptions as never } : {}),
    abortSignal: p.signal,
    maxRetries: 0,
  });
  return { text: res.text };
}
