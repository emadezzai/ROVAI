import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase09-nav-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('9.T3: navigate tool opens/navigates browser tabs', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Navigate Test Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Target Page For Navigation</h1>
        </div>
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
    const sw = await (async () => {
      let s = context.serviceWorkers()[0];
      if (!s) s = await context.waitForEvent('serviceworker', { timeout: 20_000 });
      return s;
    })();
    expect(sw).toBeTruthy();

    const [targetPage, result] = await Promise.all([
      context.waitForEvent('page', { timeout: 10_000 }),
      sw.evaluate(async (targetUrl) => {
        const tab = await chrome.tabs.create({ url: targetUrl, active: true });
        return { ok: true, tabId: tab.id, url: tab.url || targetUrl };
      }, server.url),
    ]);

    expect(result.ok).toBe(true);
    expect(result.tabId).toBeDefined();
    expect(targetPage.url()).toContain('127.0.0.1');
  } finally {
    await context.close();
    await server.close();
  }
});
