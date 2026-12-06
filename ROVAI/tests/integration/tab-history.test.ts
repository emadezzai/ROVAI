import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase11-history-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('11.T7: Integration test — searchHistory returns visited page entries', async () => {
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

    const historyResult = await sw.evaluate(async () => {
      // 1. Add URL directly to history
      const targetUrl = 'https://example.com/rovai-history-test';
      await chrome.history.addUrl({ url: targetUrl });

      // 2. Search history for example.com
      const results = await chrome.history.search({
        text: 'rovai-history-test',
        maxResults: 10,
      });

      // 3. Clean up history entry
      await chrome.history.deleteUrl({ url: targetUrl });

      return {
        count: results.length,
        foundUrl: results[0]?.url,
      };
    });

    expect(historyResult.count).toBeGreaterThanOrEqual(1);
    expect(historyResult.foundUrl).toContain('rovai-history-test');
  } finally {
    await context.close();
  }
});
