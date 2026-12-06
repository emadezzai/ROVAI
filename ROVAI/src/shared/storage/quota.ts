import { idbGetAll, idbDelete, STORES } from './idb';
import { Trace } from './schemas';

// Default Chrome storage quota is ~10MB unless unlimitedStorage is active
export const DEFAULT_QUOTA_BYTES = 10 * 1024 * 1024;

export async function getBytesInUse(keys?: string | string[]): Promise<number> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local?.getBytesInUse) {
    return 0;
  }
  return new Promise((resolve) => {
    chrome.storage.local.getBytesInUse(keys ?? null, (bytes) => {
      resolve(bytes || 0);
    });
  });
}

export async function getRemainingQuota(): Promise<{
  usedBytes: number;
  totalBytes: number;
  remainingBytes: number;
  percentageUsed: number;
}> {
  const usedBytes = await getBytesInUse();
  const totalBytes =
    typeof chrome !== 'undefined' && chrome.storage?.local?.QUOTA_BYTES
      ? chrome.storage.local.QUOTA_BYTES
      : DEFAULT_QUOTA_BYTES;

  const remainingBytes = Math.max(0, totalBytes - usedBytes);
  const percentageUsed = totalBytes > 0 ? (usedBytes / totalBytes) * 100 : 0;

  return {
    usedBytes,
    totalBytes,
    remainingBytes,
    percentageUsed,
  };
}

export async function cleanupOldTraces(keepCount = 100): Promise<number> {
  try {
    const traces = await idbGetAll<Trace>(STORES.traces);
    if (traces.length <= keepCount) {
      return 0;
    }

    // Sort oldest first
    traces.sort((a, b) => a.timestamp - b.timestamp);
    const toRemove = traces.slice(0, traces.length - keepCount);

    for (const t of toRemove) {
      await idbDelete(STORES.traces, t.id);
    }
    return toRemove.length;
  } catch {
    return 0;
  }
}
