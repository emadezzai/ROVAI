// UI-side helpers for provider settings. Secrets are sent to the background and never read back:
// the UI only ever sees "configured" flags and the last four characters.
import { MSG } from '../ipc/types';
import { CATALOG } from './catalog.generated';
import type { CatalogProvider, Kind, ProviderEntry, PublicState, Slot, SlotChoice } from './types';
import { SLOTS, SLOT_KIND } from './types';
import { pickDefault, pickFast, type ModelInfo } from './models';

export interface ProvidersReply {
  ok: boolean;
  message?: string;
  code?: string;
  data?: PublicState;
}

async function send(type: string, payload?: unknown): Promise<ProvidersReply> {
  try {
    const res = (await chrome.runtime.sendMessage({ type, payload })) as ProvidersReply | undefined;
    return res ?? { ok: false, message: 'No answer from the extension' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Could not reach the extension' };
  }
}

export const getProviders = () => send(MSG.PROVIDERS_GET);
export const saveProvider = (entry: Omit<ProviderEntry, 'status'> & { status?: ProviderEntry['status'] }, secrets: Record<string, string>) =>
  send(MSG.PROVIDERS_SAVE, { entry: { status: 'draft', ...entry }, secrets });
export const removeProvider = (id: string) => send(MSG.PROVIDERS_REMOVE, { id });
export const setSlotChoice = (slot: Slot, choice: SlotChoice | null) => send(MSG.PROVIDERS_SET_SLOT, { slot, choice });
export const signInProvider = (provider: string) => send(MSG.PROVIDERS_SIGN_IN, { provider }) as Promise<ProvidersReply & { entryId?: string }>;
export interface ModelListReply {
  ok: boolean;
  message?: string;
  data?: { models: ModelInfo[]; source: 'api' | 'catalog' };
}
/** Models a provider offers: fetched with the key (saved entry by id, or an unsaved form). */
export const listProviderModels = (
  target: { id: string } | { provider: string; settings: Record<string, unknown>; secrets: Record<string, string> },
) => send(MSG.PROVIDERS_LIST_MODELS, target) as unknown as Promise<ModelListReply>;
export const testProvider = (id: string, modelId?: string) => send(MSG.PROVIDERS_TEST, { id, modelId });

export function catalogFor(id: string): CatalogProvider | undefined {
  return CATALOG.find((c) => c.id === id);
}

export function kindsOf(providerId: string): Kind[] {
  return catalogFor(providerId)?.kinds ?? [];
}

/** Entries able to serve a slot, judged by the catalog (what the provider package really exposes). */
export function entriesForSlot(state: PublicState, slot: Slot) {
  return state.entries.filter((e) => kindsOf(e.provider).includes(SLOT_KIND[slot]));
}

/**
 * After the first save of a provider: fill every empty slot it can serve so chat works at once.
 * `languageModelId` is what the user typed for chat; other kinds use the provider's first known model.
 */
export async function autoAssignSlots(state: PublicState, entryId: string, languageModelId: string, models: ModelInfo[] = []): Promise<PublicState> {
  const entry = state.entries.find((e) => e.id === entryId);
  if (!entry) return state;
  const cat = catalogFor(entry.provider);
  let latest = state;
  for (const slot of SLOTS) {
    if (latest.slots[slot]) continue;
    const kind = SLOT_KIND[slot];
    if (!cat?.kinds.includes(kind)) continue;
    const modelId =
      slot === 'fast' ? (pickFast(models) ?? languageModelId) : kind === 'language' ? languageModelId : (pickDefault(models, kind) ?? cat.knownModels[kind]?.[0]);
    if (!modelId) continue;
    const res = await setSlotChoice(slot, { entryId, modelId });
    if (res.ok && res.data) latest = res.data;
  }
  return latest;
}

export function slugFor(providerId: string, taken: string[]): string {
  if (!taken.includes(providerId)) return providerId;
  let n = 2;
  while (taken.includes(`${providerId}-${n}`)) n++;
  return `${providerId}-${n}`;
}

const NAMES: Record<string, string> = {
  openai: 'OpenAI',
  'openai-compatible': 'OpenAI-compatible',
  minimax: 'MiniMax',
  xai: 'xAI',
  deepseek: 'DeepSeek',
  deepinfra: 'DeepInfra',
  elevenlabs: 'ElevenLabs',
  assemblyai: 'AssemblyAI',
  huggingface: 'Hugging Face',
  moonshotai: 'Moonshot AI',
  togetherai: 'Together AI',
  openrouter: 'OpenRouter',
  'amazon-bedrock': 'Amazon Bedrock',
  'google-vertex': 'Google Vertex AI',
  azure: 'Azure OpenAI',
  zai: 'Z.ai',
  'cloudflare-workers-ai': 'Cloudflare Workers AI',
  friendliai: 'FriendliAI',
  zerogpu: 'ZeroGPU',
  ollm: 'OLLM',
  'neon-ai-gateway': 'Neon AI Gateway',
  fal: 'fal',
};

/** Display names; falls back to a title-cased catalog id. */
export function providerLabel(id: string): string {
  if (NAMES[id]) return NAMES[id];
  return id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
