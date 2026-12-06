import { getSettings, updateSettings } from '../../../shared/storage/settings';
import { getApiKey } from '../api-key';
import { loadState, saveEntry, setSlot } from './store';

const MIGRATED_KEY = 'providers.migrated';
const MODEL_KEY = 'llm.model';
const BASE_URL_KEY = 'llm.baseUrl';
const LEGACY_DEFAULT_BASE = 'https://api.minimax.io/anthropic';

/**
 * One-shot move from the single-provider setup (one MiniMax key, one model, one base URL) to a
 * `minimax` provider entry with slots. Idempotent; the old keys stay in place for one release so
 * a downgrade still works.
 */
export async function migrateProviders(): Promise<{ migrated: boolean }> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return { migrated: false };
  const flag = (await chrome.storage.local.get(MIGRATED_KEY))[MIGRATED_KEY];
  if (flag) return { migrated: false };

  const state = await loadState();
  if (state.slots.chat) {
    await chrome.storage.local.set({ [MIGRATED_KEY]: 1 });
    return { migrated: false };
  }
  // No Chat slot yet: a fresh start or a half-finished run. Re-running writes the same values, so it is safe.

  const apiKey = await getApiKey();
  if (!apiKey) return { migrated: false }; // nothing to carry over; a later key re-triggers this

  const local = await chrome.storage.local.get([MODEL_KEY, BASE_URL_KEY]);
  const settings = await getSettings().catch(() => null);
  const legacyBase = typeof local[BASE_URL_KEY] === 'string' && local[BASE_URL_KEY] ? (local[BASE_URL_KEY] as string) : LEGACY_DEFAULT_BASE;
  const legacyModel = String(local[MODEL_KEY] || settings?.model || 'MiniMax-M3');

  const customBase = legacyBase.replace(/\/+$/, '') !== LEGACY_DEFAULT_BASE;
  const saved = await saveEntry(
    {
      id: 'minimax',
      provider: 'minimax',
      settings: customBase ? { baseURL: `${legacyBase.replace(/\/+$/, '')}/v1` } : {},
      auth: 'apiKey',
      status: 'ready',
    },
    { apiKey },
  );
  if (!saved.ok) return { migrated: false };

  // Keep the user's own model choice (e.g. MiniMax-M2.7); only 'auto' falls back to the default flagship.
  const chatModel = legacyModel && legacyModel !== 'auto' ? legacyModel : 'MiniMax-M3';
  const mm = (modelId: string) => ({ entryId: 'minimax', modelId });
  await setSlot('chat', mm(chatModel));
  await setSlot('agent', mm(chatModel));
  await setSlot('vision', mm(chatModel));
  await setSlot('fast', mm('MiniMax-M2.5-highspeed'));
  await setSlot('image', mm('image-01'));
  await setSlot('speech', mm('speech-2.8-hd'));

  // The per-turn model setting now means: 'auto' (route), 'default' (the slot's model) or an `entry:model` pin.
  const modelSetting = legacyModel === 'auto' ? 'auto' : legacyModel === 'MiniMax-M2.5-highspeed' ? 'minimax:MiniMax-M2.5-highspeed' : 'default';
  await updateSettings({ model: modelSetting }).catch(() => undefined);

  // Only mark done once the Chat slot really exists, so an interrupted run is retried on the next start.
  if (!(await loadState()).slots.chat) return { migrated: false };
  await chrome.storage.local.set({ [MIGRATED_KEY]: 1 });
  return { migrated: true };
}
