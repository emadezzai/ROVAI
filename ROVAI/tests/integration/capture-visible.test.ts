import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase12-visible-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

import { startTestServer } from './harness';

test('12.T4: Integration test — captureVisibleTab captures real rendered viewport', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Visible Page Test</title></head>
      <body>
        <h1 style="color:red;font-size:32px;">Visible Page Test</h1>
      </body>
    </html>
  `);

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

    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });

    const result = await sw.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find((t) => t.url?.startsWith(url));
      const windowId = targetTab?.windowId;
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId as number, { format: 'png' });

      return {
        dataUrl,
        isPng: dataUrl.startsWith('data:image/png;base64,'),
        length: dataUrl.length,
      };
    }, server.url);

    expect(result.isPng).toBe(true);
    expect(result.length).toBeGreaterThan(100);
  } finally {
    await context.close();
    await server.close();
  }
});
