import type { ZodType } from 'zod';

export async function get<T>(key: string, schema?: ZodType<T>): Promise<T | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return null;
  }
  const result = await chrome.storage.sync.get(key);
  const value = result[key];
  if (value === undefined || value === null) return null;
  return schema ? schema.parse(value) : (value as T);
}

export async function set<T>(key: string, value: T): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return;
  }
  await chrome.storage.sync.set({ [key]: value });
}

export async function remove(key: string): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return;
  }
  await chrome.storage.sync.remove(key);
}

export async function clear(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return;
  }
  await chrome.storage.sync.clear();
}

export async function list(prefix?: string): Promise<Record<string, unknown>> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return {};
  }
  const all = await chrome.storage.sync.get(null);
  if (!prefix) return all;
  return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(prefix)));
}
