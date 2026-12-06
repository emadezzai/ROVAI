const CONSENT_KEY = 'analytics.consent';

export async function hasConsent(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return true; // default in non-extension environments
  }
  const res = await chrome.storage.local.get(CONSENT_KEY);
  if (res && res[CONSENT_KEY] !== undefined) {
    return Boolean(res[CONSENT_KEY]);
  }
  return true; // Default opt-in per Phase 15 telemetryEnabled: true
}

export async function setConsent(allowed: boolean): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [CONSENT_KEY]: allowed });
  }
}

export async function requestConsent(): Promise<boolean> {
  const existing = await hasConsent();
  return existing;
}
