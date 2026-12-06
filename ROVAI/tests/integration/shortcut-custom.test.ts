/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase17-shortcut-custom-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('17.T6: Integration test — Custom shortcut recording and storage persistence', async () => {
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
    const optionsUrl = `chrome-extension://${extensionId}/src/options/options.html#shortcuts`;

    const page = await context.newPage();
    await page.goto(optionsUrl, { waitUntil: 'domcontentloaded' });

    // Click shortcut capture button for open-sidecar
    const badgeBtn = page.locator('#btn-shortcut-open-sidecar');
    await expect(badgeBtn).toBeVisible({ timeout: 10_000 });
    await badgeBtn.click();

    // Verify it enters capture mode
    await expect(badgeBtn).toContainText('Press keys...');

    // Press Alt+X
    await page.keyboard.press('Alt+KeyX');

    // Verify button updates to new combination
    await expect(badgeBtn).toContainText('Alt+X');

    // Query storage via service worker
    const overrides = await sw.evaluate(async () => {
      const res = await chrome.storage.sync.get('shortcutOverrides');
      return res?.shortcutOverrides;
    });

    expect(overrides).toBeTruthy();
    expect((overrides as any)['open-sidecar']).toBe('Alt+X');
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
