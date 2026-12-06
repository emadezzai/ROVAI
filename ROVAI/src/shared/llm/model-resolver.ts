import type { LanguageModel } from 'ai';

export interface ResolveRequest {
  /** Logical slot ('chat' | 'agent' | 'fast' | 'vision'); defaults to 'chat'. */
  slot?: string;
  /** `entryId:modelId` reference, or a bare model id for the slot's provider entry. */
  model?: string;
  /** Explicit credentials (test seam / unsaved-key check): Anthropic-wire endpoint, e.g. MiniMax. */
  apiKey?: string;
  baseURL?: string;
}

export interface ResolvedModel {
  model: LanguageModel;
  modelId: string;
  providerId: string;
  /** `providerOptions` configured for the slot (documented per provider). */
  providerOptions?: Record<string, Record<string, unknown>>;
  /** False when the model rejects an explicit reasoning setting (MiniMax M2.x thinks by default). */
  reasoning?: boolean;
}

export type ModelResolver = (req: ResolveRequest) => Promise<ResolvedModel>;

let resolver: ModelResolver | null = null;

/** The background registers the real resolver at start-up; shared code never imports background modules. */
export function setModelResolver(fn: ModelResolver | null): void {
  resolver = fn;
}

export function getModelResolver(): ModelResolver {
  if (!resolver) throw new Error('No model resolver registered (add a provider in Settings → Providers)');
  return resolver;
}
