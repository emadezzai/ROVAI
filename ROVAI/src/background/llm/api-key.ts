const API_KEY_STORAGE_KEY = 'llm.apiKey';

let cachedKey: string | null | undefined = undefined;
let listenerRegistered = false;

function ensureStorageListener(): void {
  if (listenerRegistered) return;
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  listenerRegistered = true;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && API_KEY_STORAGE_KEY in changes) {
      const next = changes[API_KEY_STORAGE_KEY]?.newValue;
      cachedKey = typeof next === 'string' && next.length > 0 ? next : null;
    }
  });
}

export function resetApiKeyCacheForTesting(): void {
  cachedKey = undefined;
  listenerRegistered = false;
}

export async function getApiKey(): Promise<string | null> {
  ensureStorageListener();
  if (cachedKey !== undefined) return cachedKey;
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return null;
  }
  const data = await chrome.storage.local.get(API_KEY_STORAGE_KEY);
  const raw = data[API_KEY_STORAGE_KEY];
  const val = typeof raw === 'string' && raw.length > 0 ? raw : null;
  cachedKey = val;
  return val;
}

export async function setApiKey(key: string): Promise<void> {
  ensureStorageListener();
  const trimmed = key.trim();
  if (trimmed.length < 10 || trimmed.length > 500 || /\s/.test(trimmed)) {
    throw new Error('invalid-key');
  }
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [API_KEY_STORAGE_KEY]: trimmed });
  }
  cachedKey = trimmed;
}

export async function clearApiKey(): Promise<void> {
  ensureStorageListener();
  cachedKey = null;
  if (typeof chrome === 'undefined' || !chrome.storage) return;
  if (chrome.storage.local) {
    await chrome.storage.local.remove(API_KEY_STORAGE_KEY);
  }
  if (chrome.storage.session) {
    await chrome.storage.session.remove(API_KEY_STORAGE_KEY).catch(() => {});
  }
  if (chrome.storage.sync) {
    try {
      const res = await chrome.storage.sync.get('settings');
      const settings = res?.settings as Record<string, unknown> | undefined;
      if (settings && 'apiKey' in settings) {
        const { apiKey: _removed, ...rest } = settings;
        await chrome.storage.sync.set({ settings: rest });
      }
    } catch {
      /* sync may be unavailable */
    }
  }
}

export async function apiKeyStatus(): Promise<{ configured: boolean; last4: string | null }> {
  const key = await getApiKey();
  if (!key) return { configured: false, last4: null };
  return { configured: true, last4: key.slice(-4) };
}
