import { useState, useEffect, useCallback } from 'react';
import { MSG } from '../../shared/ipc/types';

async function apiKeyPresent(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return false;
  try {
    const res = (await chrome.runtime.sendMessage({
      type: MSG.SETTINGS_API_KEY_STATUS,
    })) as { ok?: boolean; data?: { configured?: boolean } };
    return Boolean(res?.ok && res.data?.configured);
  } catch {
    return false;
  }
}

export function useSession() {
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      setHasApiKey(await apiKeyPresent());
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && Object.keys(changes).some((k) => k.startsWith('llm.') || k.startsWith('providers.'))) {
        void refreshSession();
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, [refreshSession]);

  return {
    session: { apiKey: hasApiKey },
    hasApiKey,
    isLoading,
    refreshSession,
  };
}
