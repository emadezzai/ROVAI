/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase14-storage-quota-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('14.T8: Integration test — storage quota tracking and bulk data handling', async () => {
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

    const result = await sw.evaluate(async () => {
      // 1. Initial bytes in use
      const initialBytes = await new Promise<number>((resolve) => {
        chrome.storage.local.getBytesInUse(null, (b) => resolve(b || 0));
      });

      // 2. Store substantial chunk of data
      const samplePayload = {
        key: 'bulk_test_data',
        payload: 'A'.repeat(50_000), // 50KB payload
      };
      await chrome.storage.local.set({ [samplePayload.key]: samplePayload });

      // 3. Measure updated bytes
      const updatedBytes = await new Promise<number>((resolve) => {
        chrome.storage.local.getBytesInUse(null, (b) => resolve(b || 0));
      });

      const quotaBytes = chrome.storage.local.QUOTA_BYTES || 10 * 1024 * 1024;
      const remainingBytes = Math.max(0, quotaBytes - updatedBytes);

      // Clean up
      await chrome.storage.local.remove(samplePayload.key);

      const finalBytes = await new Promise<number>((resolve) => {
        chrome.storage.local.getBytesInUse(null, (b) => resolve(b || 0));
      });

      return {
        initialBytes,
        updatedBytes,
        quotaBytes,
        remainingBytes,
        finalBytes,
      };
    });

    expect(result.updatedBytes).toBeGreaterThan(result.initialBytes);
    expect(result.updatedBytes).toBeGreaterThanOrEqual(50_000);
    expect(result.remainingBytes).toBeGreaterThan(0);
    expect(result.finalBytes).toBeLessThan(result.updatedBytes);
  } finally {
    await context.close();
  }
});
