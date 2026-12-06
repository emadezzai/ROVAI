const ONBOARDING_KEY = 'onboarding.completed';
const ONBOARDING_SKIPPED_KEY = 'onboarding.skippedStep';
const ONBOARDING_VERSION = 1;

export async function isOnboardingComplete(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return false;
  }
  const stored = await chrome.storage.local.get(ONBOARDING_KEY);
  return stored[ONBOARDING_KEY] === ONBOARDING_VERSION;
}

export async function completeOnboarding(): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({
      [ONBOARDING_KEY]: ONBOARDING_VERSION,
      'onboarding.completedAt': Date.now(),
    });
    await chrome.storage.local.remove(ONBOARDING_SKIPPED_KEY);
  }
}

export async function resetOnboarding(): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.remove([ONBOARDING_KEY, ONBOARDING_SKIPPED_KEY, 'onboarding.completedAt']);
  }
}

export async function skipOnboarding(step: number): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({
      [ONBOARDING_SKIPPED_KEY]: step,
      'onboarding.skippedAt': Date.now(),
    });
  }
}

export async function getSkippedStep(): Promise<number | null> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return null;
  }
  const stored = await chrome.storage.local.get(ONBOARDING_SKIPPED_KEY);
  return typeof stored[ONBOARDING_SKIPPED_KEY] === 'number' ? stored[ONBOARDING_SKIPPED_KEY] : null;
}
