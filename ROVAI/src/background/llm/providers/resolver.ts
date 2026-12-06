import { createMiniMax } from '@ai-sdk/minimax';
import type { LanguageModel } from 'ai';
import type { ModelResolver, ResolveRequest, ResolvedModel } from '../../../shared/llm/model-resolver';
import { getRegistry } from './registry';
import { loadState } from './store';
import type { Slot } from '../../../shared/providers/types';

const LANGUAGE_SLOTS: readonly string[] = ['chat', 'agent', 'fast', 'vision'];

/** MiniMax M2.x models think by default and reject an explicit reasoning parameter; only M3 accepts it. */
export function allowsReasoning(providerId: string, modelId: string): boolean {
  return providerId !== 'minimax' || modelId.toLowerCase().includes('m3');
}

function slotOf(req: ResolveRequest): Slot {
  return (LANGUAGE_SLOTS.includes(req.slot ?? '') ? req.slot : 'chat') as Slot;
}

/** Legacy explicit credentials: an Anthropic-wire endpoint (MiniMax's, or a local test server). */
function explicit(req: ResolveRequest): ResolvedModel {
  const base = req.baseURL ? `${req.baseURL.replace(/\/+$/, '')}/v1` : undefined;
  const provider = createMiniMax({ apiKey: req.apiKey, ...(base ? { baseURL: base } : {}) });
  const modelId = req.model && req.model !== 'auto' ? req.model : 'MiniMax-M3';
  return { model: provider.languageModel(modelId) as LanguageModel, modelId, providerId: 'minimax', reasoning: allowsReasoning('minimax', modelId) };
}

export const resolveLanguageModel: ModelResolver = async (req) => {
  if (req.apiKey) return explicit(req);

  const state = await loadState();
  const slot = slotOf(req);
  const choice = state.slots[slot] ?? state.slots.chat;
  const ref = req.model && req.model !== 'auto' ? req.model : undefined;

  let entryId: string | undefined;
  let modelId: string | undefined;
  if (ref) {
    const idx = ref.indexOf(':');
    const head = idx > 0 ? ref.slice(0, idx) : '';
    if (head && state.entries.some((e) => e.id === head)) {
      entryId = head;
      modelId = ref.slice(idx + 1);
    } else if (choice) {
      // A bare model id (e.g. from older settings) runs on the slot's provider.
      entryId = choice.entryId;
      modelId = ref;
    }
  } else if (choice) {
    entryId = choice.entryId;
    modelId = choice.modelId;
  }

  const entry = state.entries.find((e) => e.id === entryId);
  if (!entry || !modelId) {
    throw new Error('No AI provider is set up for this task. Open Settings → Providers and choose a model.');
  }
  const registry = await getRegistry();
  const model = registry.languageModel(`${entry.id}:${modelId}` as never) as LanguageModel;
  const providerOptions = choice && choice.entryId === entry.id && choice.modelId === modelId ? choice.providerOptions : undefined;
  return { model, modelId, providerId: entry.provider, providerOptions, reasoning: allowsReasoning(entry.provider, modelId) };
};
