/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase20-full-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('20.T5: Integration test — Full onboarding walk-through sets completion in storage', async () => {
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

    // Step 0: Welcome
    await page.waitForSelector('[data-testid="step-welcome"]');
    expect(await page.locator('.ob-title').first().textContent()).toContain('Read, ask and act on any page');

    // Click Next 6 times to advance to Done step
    for (let i = 0; i < 6; i++) {
      const nextBtn = page.locator('[data-testid="btn-next"]');
      await nextBtn.click();
      await page.waitForTimeout(100);
    }

    // Step 6: Done step
    await page.waitForSelector('[data-testid="step-done"]');
    expect(await page.locator('[data-testid="step-done"]').textContent()).toContain("You're set.");
    await page.screenshot({ path: '/tmp/rovai-008-done.png' });

    // Click Open NTP / Start Browsing
    const finishBtn = page.locator('[data-testid="btn-open-ntp"]');
    await finishBtn.click();
    await new Promise((r) => setTimeout(r, 300));

    // Verify completion stored in storage
    const completed = await sw.evaluate(async () => {
      const res = await (chrome as any).storage.local.get('onboarding.completed');
      return res['onboarding.completed'];
    });

    expect(completed).toBe(1);
  } finally {
    await context.close();
  }
});
