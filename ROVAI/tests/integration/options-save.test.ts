/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase15-options-save-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('15.T7: Integration test — Settings updates persist to chrome.storage.sync', async () => {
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

    const extensionId = sw.url().split('/')[2];
    const optionsUrl = `chrome-extension://${extensionId}/src/options/options.html#general`;

    const page = await context.newPage();
    await page.goto(optionsUrl, { waitUntil: 'domcontentloaded' });

    // Toggle auto-open on selection
    const toggleLabel = page.locator('label[for="autoOpenOnSelection"]');
    await expect(toggleLabel).toBeVisible({ timeout: 10_000 });
    await toggleLabel.click();
    await expect(page.locator('#autoOpenOnSelection')).toBeChecked();

    // Select language 'ar'
    const languageSelect = page.locator('#language');
    await expect(languageSelect).toBeVisible();
    await languageSelect.selectOption('ar');

    // Verify toast appears
    const toast = page.locator('.save-toast');
    await expect(toast).toBeVisible({ timeout: 5_000 });
    expect(await toast.textContent()).toContain('Settings saved');

    // Query storage via service worker
    const storedSettings = await sw.evaluate(async () => {
      const res = await chrome.storage.sync.get('settings');
      return res?.settings;
    });

    expect(storedSettings).toBeTruthy();
    expect((storedSettings as any).autoOpenOnSelection).toBe(true);
    expect((storedSettings as any).language).toBe('ar');
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
