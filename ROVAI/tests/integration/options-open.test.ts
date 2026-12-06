/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase15-options-open-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('15.T6: Integration test — Options page opens, mounts React UI, and navigates sections', async () => {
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
    const optionsUrl = `chrome-extension://${extensionId}/src/options/options.html`;

    const page = await context.newPage();
    await page.goto(optionsUrl, { waitUntil: 'domcontentloaded' });

    // Verify Title
    await expect(page).toHaveTitle(/ROVAI.*Settings/i);

    // Verify Brand title
    const brand = page.locator('.brand-title');
    await expect(brand).toBeVisible({ timeout: 10_000 });
    expect(await brand.textContent()).toContain('ROVAI');

    // Verify all 8 sidebar tabs exist
    const navItems = page.locator('.sidebar-nav .nav-item');
    await expect(navItems).toHaveCount(8);

    // Verify General section visible initially
    await expect(page.locator('[data-testid="section-general"]')).toBeVisible();

    // Click Model tab
    await page.locator('button.nav-item:has-text("Model")').click();
    await expect(page.locator('[data-testid="section-model"]')).toBeVisible();
    await expect(page.locator('#apiKeyInput')).toBeVisible();

    // Click Appearance tab
    await page.locator('button.nav-item:has-text("Appearance")').click();
    await expect(page.locator('[data-testid="section-appearance"]')).toBeVisible();

    // Click Privacy tab
    await page.locator('button.nav-item:has-text("Privacy")').click();
    await expect(page.locator('[data-testid="section-privacy"]')).toBeVisible();

    // Click Account tab
    await page.locator('button.nav-item:has-text("Account")').click();
    await expect(page.locator('[data-testid="section-account"]')).toBeVisible();
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
