/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase13-ntp-load-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('13.T4: Integration test — NTP loads with greeting, search box and suggestion chips', async () => {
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

    // Verify title
    await expect(page).toHaveTitle('New Tab');

    // Verify greeting
    const greeting = page.locator('#ntp-greeting');
    await expect(greeting).toBeVisible({ timeout: 10_000 });
    const text = await greeting.textContent();
    expect(text).toMatch(/Good (morning|afternoon|evening)/i);

    // Verify search input
    const searchInput = page.locator('#ntp-search-input');
    await expect(searchInput).toBeVisible();

    // Verify suggestion chips
    const chips = page.locator('.cc-ntp-chip');
    await expect(chips.first()).toBeVisible();
    expect(await chips.count()).toBeGreaterThanOrEqual(4);
  } finally {
    await context.close();
  }
});
