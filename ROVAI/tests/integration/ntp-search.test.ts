/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase13-ntp-search-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('13.T5: Integration test — NTP search box submits and navigates to Google search', async () => {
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
    const ntpUrl = `chrome-extension://${extensionId}/src/ntp/index.html`;

    const page = await context.newPage();
    await page.goto(ntpUrl, { waitUntil: 'domcontentloaded' });

    const searchInput = page.locator('#ntp-search-input');
    await expect(searchInput).toBeVisible({ timeout: 10_000 });

    await searchInput.fill('rovai autonomous browser agent');

    // Submit search and listen for navigation or request to Google search
    await Promise.all([
      page.waitForURL(/google\.com\/(search|sorry)/i, { timeout: 15_000 }).catch(() => null),
      searchInput.press('Enter'),
    ]);

    const currentUrl = page.url();
    expect(currentUrl).toMatch(/google\.com\/(search|sorry)/i);
    expect(currentUrl).toContain('rovai');
  } finally {
    await context.close();
  }
});
