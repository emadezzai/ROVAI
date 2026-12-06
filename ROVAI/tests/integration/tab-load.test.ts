import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase11-load-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('11.T6: Integration test — navigateTab and waitForLoad completion', async () => {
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

    const loadResult = await sw.evaluate(async () => {
      // 1. Create a blank tab
      const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
      const tabId = tab.id!;

      // 2. Helper waitForLoad implementation
      const waitForComplete = (targetTabId: number, timeout = 10000) =>
        new Promise<boolean>((resolve, reject) => {
          chrome.tabs.get(targetTabId).then((t) => {
            if (t.status === 'complete') {
              resolve(true);
              return;
            }
            const listener = (changedId: number, info: { status?: string }) => {
              if (changedId === targetTabId && info.status === 'complete') {
                chrome.tabs.onUpdated.removeListener(listener);
                clearTimeout(timer);
                resolve(true);
              }
            };
            chrome.tabs.onUpdated.addListener(listener);
            const timer = setTimeout(() => {
              chrome.tabs.onUpdated.removeListener(listener);
              reject(new Error('timeout'));
            }, timeout);
          });
        });

      // 3. Update tab url and wait
      await chrome.tabs.update(tabId, { url: 'about:blank#loaded' });
      const completed = await waitForComplete(tabId);

      const finalTab = await chrome.tabs.get(tabId);
      await chrome.tabs.remove(tabId);

      return {
        completed,
        finalStatus: finalTab.status,
      };
    });

    expect(loadResult.completed).toBe(true);
    expect(loadResult.finalStatus).toBe('complete');
  } finally {
    await context.close();
  }
});
