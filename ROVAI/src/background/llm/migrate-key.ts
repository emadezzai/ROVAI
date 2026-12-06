import { deriveKey, decrypt } from '../../shared/storage/encryption';
import { resetApiKeyCacheForTesting } from './api-key';

const LEGACY_SEED = 'rovai-auth-key-v1';
const API_KEY_STORAGE_KEY = 'llm.apiKey';
const MODEL_KEY = 'llm.model';
const BASE_URL_KEY = 'llm.baseUrl';
const SCHEMA_VERSION_KEY = 'schemaVersion';

function isLikelyCiphertext(val: string): boolean {
  return val.length >= 40 && val.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(val);
}

async function resolveLegacyValue(raw: unknown): Promise<string | null> {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const key = await deriveKey(LEGACY_SEED);
    const decrypted = (await decrypt(trimmed, key)).trim();
    if (/^[\x21-\x7e]{10,}$/.test(decrypted)) return decrypted;
  } catch {
    /* not encrypted with legacy seed */
  }

  if (!isLikelyCiphertext(trimmed) && /^[\x21-\x7e]{10,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function migrateApiKeyV2(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

  const localData = await chrome.storage.local.get([
    SCHEMA_VERSION_KEY,
    API_KEY_STORAGE_KEY,
    MODEL_KEY,
    BASE_URL_KEY,
  ]);
  const version = typeof localData[SCHEMA_VERSION_KEY] === 'number' ? localData[SCHEMA_VERSION_KEY] : 0;
  if (version >= 2) return;

  let syncSettings: Record<string, unknown> | undefined;
  if (chrome.storage.sync) {
    try {
      const syncData = await chrome.storage.sync.get('settings');
      if (syncData?.settings && typeof syncData.settings === 'object') {
        syncSettings = syncData.settings as Record<string, unknown>;
      }
    } catch {
      /* sync unavailable */
    }
  }

  let sessionData: Record<string, unknown> = {};
  if (chrome.storage.session) {
    try {
      sessionData = await chrome.storage.session.get([API_KEY_STORAGE_KEY, MODEL_KEY, BASE_URL_KEY]);
    } catch {
      /* session unavailable */
    }
  }

  // Priority: sync.settings.apiKey -> session llm.apiKey -> local llm.apiKey
  let resolvedKey: string | null = null;
  if (syncSettings && typeof syncSettings.apiKey === 'string' && syncSettings.apiKey.trim()) {
    resolvedKey = await resolveLegacyValue(syncSettings.apiKey);
  }
  if (!resolvedKey && sessionData[API_KEY_STORAGE_KEY] !== undefined) {
    resolvedKey = await resolveLegacyValue(sessionData[API_KEY_STORAGE_KEY]);
  }
  if (!resolvedKey && localData[API_KEY_STORAGE_KEY] !== undefined) {
    resolvedKey = await resolveLegacyValue(localData[API_KEY_STORAGE_KEY]);
  }

  const localUpdates: Record<string, unknown> = { [SCHEMA_VERSION_KEY]: 2 };
  if (resolvedKey) {
    localUpdates[API_KEY_STORAGE_KEY] = resolvedKey;
  }
  if (!localData[MODEL_KEY] && typeof sessionData[MODEL_KEY] === 'string' && sessionData[MODEL_KEY]) {
    localUpdates[MODEL_KEY] = sessionData[MODEL_KEY];
  }
  if (!localData[BASE_URL_KEY] && typeof sessionData[BASE_URL_KEY] === 'string' && sessionData[BASE_URL_KEY]) {
    localUpdates[BASE_URL_KEY] = sessionData[BASE_URL_KEY];
  }

  await chrome.storage.local.set(localUpdates);

  // Remove only an unreadable legacy ciphertext. A plaintext value that is already
  // in the v2 format is the user's key, even when it fails the legacy length check.
  const localRaw = localData[API_KEY_STORAGE_KEY];
  if (!resolvedKey && typeof localRaw === 'string' && isLikelyCiphertext(localRaw.trim())) {
    await chrome.storage.local.remove(API_KEY_STORAGE_KEY);
  }

  if (syncSettings && 'apiKey' in syncSettings && chrome.storage.sync) {
    const { apiKey: _removed, ...rest } = syncSettings;
    await chrome.storage.sync.set({ settings: rest }).catch(() => {});
  }

  if (chrome.storage.session) {
    await chrome.storage.session
      .remove([API_KEY_STORAGE_KEY, MODEL_KEY, BASE_URL_KEY])
      .catch(() => {});
  }

  resetApiKeyCacheForTesting();
}

/** Calls `cb` whenever the pre-providers single key is written (older profiles, restored backups, test fixtures). */
export function onLegacyKeyWritten(cb: () => void): void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[API_KEY_STORAGE_KEY]?.newValue) cb();
  });
}
