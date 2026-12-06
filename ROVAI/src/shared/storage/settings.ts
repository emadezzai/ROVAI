import * as sync from './sync';
import { Settings, SettingsSchema } from './schemas';

let cachedSettings: Settings | null = null;

export async function getSettings(): Promise<Settings> {
  if (cachedSettings) return cachedSettings;
  try {
    const stored = await sync.get('settings', SettingsSchema);
    cachedSettings = stored || SettingsSchema.parse({});
  } catch {
    cachedSettings = SettingsSchema.parse({});
  }
  return cachedSettings;
}

// Keys that are sync bookkeeping — changing only these must NOT bump the
// "settings changed" clock, or two devices ping-pong forever.
const SYNC_META_KEYS = new Set(['syncLastAt', 'settingsUpdatedAt']);

export async function updateSettings(partial: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const isMetaOnly = Object.keys(partial).every((k) => SYNC_META_KEYS.has(k));
  const merged = {
    ...current,
    ...partial,
    ...(isMetaOnly ? {} : { settingsUpdatedAt: Date.now() }),
  };
  const validated = SettingsSchema.parse(merged);
  await sync.set('settings', validated);
  cachedSettings = validated;
  return validated;
}

export function subscribeToSettings(callback: (settings: Settings) => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area === 'sync' && changes.settings) {
      try {
        const next = SettingsSchema.parse(changes.settings.newValue);
        cachedSettings = next;
        callback(next);
      } catch {
        // ignore malformed update
      }
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => {
    chrome.storage.onChanged.removeListener(listener);
  };
}

export function resetSettingsCache(): void {
  cachedSettings = null;
}
