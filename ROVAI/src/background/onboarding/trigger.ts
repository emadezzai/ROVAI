import { isOnboardingComplete } from '../../shared/onboarding/state';

export async function openOnboardingPage(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.create) return;
  const url = chrome.runtime.getURL('src/onboarding/index.html');
  await chrome.tabs.create({ url, active: true });
}

export async function handleInstallEvent(details: chrome.runtime.InstalledDetails): Promise<void> {
  if (details.reason === 'install') {
    await openOnboardingPage();
  } else if (details.reason === 'update') {
    const completed = await isOnboardingComplete();
    if (!completed) {
      await openOnboardingPage();
    }
  }
}
