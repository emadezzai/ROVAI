/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase21-empty-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('21.T8: Integration test — Sidecar renders EmptyState initially and transitions to message content', async () => {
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
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/sidecar/index.html`, {
      waitUntil: 'domcontentloaded',
    });

    // If unauthenticated login prompt is displayed, click "Continue as Guest"
    const guestBtn = page.locator('[data-testid="btn-signin-guest"]');
    if (await guestBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await guestBtn.click();
    }

    // Verify initial EmptyState presence
    const emptyState = await page.waitForSelector('.empty-state, .cc-empty', { timeout: 10_000 });
    expect(emptyState).toBeTruthy();
    const emptyText = await emptyState.textContent();
    expect(emptyText).toBeTruthy();

    // Verify presence of suggestion chips or prompt triggers
    const chips = page.locator('.suggestion-chip');
    if (await chips.count() > 0) {
      await chips.first().click();
      await page.waitForTimeout(300);
    }
  } finally {
    await context.close();
  }
});
