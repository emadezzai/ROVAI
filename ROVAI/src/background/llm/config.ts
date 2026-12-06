import type { LLMConfig } from '../../shared/llm/types';
import { getSettings } from '../../shared/storage/settings';
import { getApiKey } from './api-key';
import { loadState } from './providers/store';

const MODEL_KEY = 'llm.model';
const BASE_URL_KEY = 'llm.baseUrl';

export async function getLLMConfig(): Promise<LLMConfig> {
  const [apiKey, providerState, settings, localData] = await Promise.all([
    getApiKey(),
    loadState().catch(() => null),
    getSettings().catch(() => null),
    typeof chrome !== 'undefined' && chrome.storage?.local
      ? chrome.storage.local.get([MODEL_KEY, BASE_URL_KEY]).catch(() => ({} as Record<string, unknown>))
      : Promise.resolve({} as Record<string, unknown>),
  ]);

  const localModel =
    typeof localData[MODEL_KEY] === 'string' && localData[MODEL_KEY]
      ? (localData[MODEL_KEY] as string)
      : undefined;
  const localBaseUrl =
    typeof localData[BASE_URL_KEY] === 'string' && localData[BASE_URL_KEY]
      ? (localData[BASE_URL_KEY] as string)
      : undefined;

  return {
    configured: !!providerState?.slots.chat,
    apiKey: apiKey ?? '',
    model: localModel || settings?.model || 'default',
    baseUrl: localBaseUrl || 'https://api.minimax.io/anthropic',
  };
}

export async function setModelConfig(p: { model?: string; baseUrl?: string }): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const updates: Record<string, string> = {};
  if (p.model !== undefined) updates[MODEL_KEY] = p.model;
  if (p.baseUrl !== undefined) updates[BASE_URL_KEY] = p.baseUrl;
  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }
}
