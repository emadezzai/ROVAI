/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-scroll-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL scroll action scrolls window from SW and reports accurate scroll coordinates', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Scroll Test</title></head>
      <body style="height: 5000px; margin: 0; padding: 0;">
        <div style="height: 2000px; background: #eee;">Top</div>
        <div id="target" style="height: 100px; background: #20808D;">Target Section</div>
        <div style="height: 2900px;">Bottom</div>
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

    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForLoadState('domcontentloaded');

    const tabId = await getTabIdForUrl(sw, '/test');
    const result = await sendToolCall(sw, tabId, 'scrollBy', { delta: { x: 0, y: 1000 } });

    expect(result.ok).toBe(true);
    expect(result.scrollY).toBe(1000);

    const actualScrollY = await page.evaluate(() => window.scrollY);
    expect(actualScrollY).toBe(1000);
  } finally {
    await context.close();
    await server.close();
  }
});
