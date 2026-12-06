/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase20-skip-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('20.T6: Integration test — Skipping onboarding records skippedStep in storage', async () => {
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
    await page.goto(`chrome-extension://${extensionId}/src/onboarding/index.html`, {
      waitUntil: 'domcontentloaded',
    });

    await page.waitForSelector('[data-testid="step-welcome"]');

    // Click Next to move to step 1 (Permissions)
    await page.locator('[data-testid="btn-next"]').click();
    await page.waitForSelector('[data-testid="step-permissions"]');

    // Click Skip button
    await page.locator('[data-testid="btn-skip"]').click();
    await new Promise((r) => setTimeout(r, 600));

    // Verify skipped step is recorded in storage
    const skippedStep = await sw.evaluate(async () => {
      const res = await (chrome as any).storage.local.get('onboarding.skippedStep');
      return res['onboarding.skippedStep'];
    });

    expect(skippedStep).toBe(1);
  } finally {
    await context.close();
  }
});
