import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase11-lifecycle-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('11.T4: Integration test — tab open and close lifecycle via service worker', async () => {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
    ],
  });

  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    expect(sw).toBeTruthy();

    const lifecycleResult = await sw.evaluate(async () => {
      // 1. Create a tab
      const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
      const tabId = tab.id!;

      // 2. Verify tab exists
      const retrieved = await chrome.tabs.get(tabId);
      const existsInitially = Boolean(retrieved && retrieved.id === tabId);

      // 3. Close the tab
      await chrome.tabs.remove(tabId);

      // 4. Verify removal
      let existsAfterRemove = false;
      try {
        await chrome.tabs.get(tabId);
        existsAfterRemove = true;
      } catch {
        existsAfterRemove = false;
      }

      return {
        tabId,
        existsInitially,
        existsAfterRemove,
      };
    });

    expect(lifecycleResult.existsInitially).toBe(true);
    expect(lifecycleResult.existsAfterRemove).toBe(false);
  } finally {
    await context.close();
  }
});
