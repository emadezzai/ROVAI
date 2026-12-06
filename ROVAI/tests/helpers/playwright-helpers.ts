import { chromium, Browser, BrowserContext } from '@playwright/test';
import path from 'path';

export async function launchWithExtension(): Promise<{
  browser: Browser;
  context: BrowserContext;
  extensionId: string;
}> {
  const pathToExtension = path.join(__dirname, '../../dist');
  const userDataDir = `/tmp/rovai-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${pathToExtension}`,
      `--load-extension=${pathToExtension}`,
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
    ],
  });

  let sw = context.serviceWorkers()[0];
  if (!sw) {
    sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
  }

  const extensionId = sw.url().split('/')[2];

  return {
    browser: context as unknown as Browser,
    context,
    extensionId,
  };
}

export function getSidepanelUrl(extensionId: string): string {
  return `chrome-extension://${extensionId}/src/sidecar/index.html`;
}

export function getOverlayUrl(extensionId: string): string {
  return `chrome-extension://${extensionId}/src/overlay/index.html`;
}

export function getNtpUrl(extensionId: string): string {
  return `chrome-extension://${extensionId}/src/ntp/index.html`;
}

export function getOnboardingUrl(extensionId: string): string {
  return `chrome-extension://${extensionId}/src/onboarding/index.html`;
}

export function getOptionsUrl(extensionId: string): string {
  return `chrome-extension://${extensionId}/src/options/options.html`;
}
