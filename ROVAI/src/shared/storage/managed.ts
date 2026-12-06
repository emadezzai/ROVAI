export async function get<T>(key: string): Promise<T | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.managed) {
    return null;
  }
  try {
    const result = await chrome.storage.managed.get(key);
    const value = result[key];
    return value !== undefined ? (value as T) : null;
  } catch {
    return null;
  }
}

export async function list(): Promise<Record<string, unknown>> {
  if (typeof chrome === 'undefined' || !chrome.storage?.managed) {
    return {};
  }
  try {
    return await chrome.storage.managed.get(null);
  } catch {
    return {};
  }
}
