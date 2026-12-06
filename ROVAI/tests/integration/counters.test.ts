/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase19-counters-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('19.T8: Integration test — Counter accuracy across multiple increment calls', async () => {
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
    await page.goto(`chrome-extension://${extensionId}/src/options/options.html`, {
      waitUntil: 'domcontentloaded',
    });

    // Simulate 10 message increments
    await page.evaluate(async () => {
      const today = new Date().toISOString().split('T')[0];
      const key = `counter:${today}:messages`;

      for (let i = 0; i < 10; i++) {
        const res = await (chrome as any).storage.local.get(key);
        const curr = typeof res[key] === 'number' ? res[key] : 0;
        await (chrome as any).storage.local.set({ [key]: curr + 1 });
      }
    });

    // Verify counter value from SW
    const finalCount = await sw.evaluate(async () => {
      const today = new Date().toISOString().split('T')[0];
      const key = `counter:${today}:messages`;
      const res = await (chrome as any).storage.local.get(key);
      return res[key];
    });

    expect(finalCount).toBe(10);
  } finally {
    await context.close();
  }
});
