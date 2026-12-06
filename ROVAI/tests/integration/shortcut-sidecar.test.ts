/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase17-shortcut-sidecar-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('17.T5: Integration test — Sidecar keyboard shortcut Cmd+I / Ctrl+I focuses message textarea', async () => {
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
    const sidecarUrl = `chrome-extension://${extensionId}/src/sidecar/index.html`;

    const page = await context.newPage();
    await page.goto(sidecarUrl, { waitUntil: 'domcontentloaded' });

    const textarea = page.locator('.message-textarea');
    await expect(textarea).toBeVisible({ timeout: 10_000 });

    // Click outside input
    await page.locator('.brand-title').click();
    await expect(textarea).not.toBeFocused();

    // Trigger Cmd+I (or Control+I)
    const isMac = process.platform === 'darwin';
    if (isMac) {
      await page.keyboard.press('Meta+KeyI');
    } else {
      await page.keyboard.press('Control+KeyI');
    }

    // Verify textarea received focus
    await expect(textarea).toBeFocused({ timeout: 5_000 });
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
