const CONSENT_STORAGE_KEY = 'rovai_cdp_debugger_consent';

export class CDPConsentManager {
  private inMemoryConsent = false;

  async hasConsent(): Promise<boolean> {
    if (this.inMemoryConsent) return true;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const data = await chrome.storage.local.get(CONSENT_STORAGE_KEY);
        this.inMemoryConsent = Boolean(data[CONSENT_STORAGE_KEY]);
        return this.inMemoryConsent;
      } catch {
        return this.inMemoryConsent;
      }
    }
    return true;
  }

  async grantConsent(): Promise<void> {
    this.inMemoryConsent = true;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        await chrome.storage.local.set({ [CONSENT_STORAGE_KEY]: true });
      } catch {
        // ignore
      }
    }
  }

  async revokeConsent(): Promise<void> {
    this.inMemoryConsent = false;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        await chrome.storage.local.remove(CONSENT_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }
}

export const cdpConsentManager = new CDPConsentManager();
