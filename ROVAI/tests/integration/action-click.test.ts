/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-click-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL click action executes from SW via chrome.tabs.sendMessage and clicks element', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Click Test</title></head>
      <body>
        <button id="x" onclick="window.__clicked=true">Click</button>
        <script>window.__clicked = false;</script>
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
    const result = await sendToolCall(sw, tabId, 'click', { selector: '#x' });

    expect(result.ok).toBe(true);
    expect(result.rect.width).toBeGreaterThan(0);
    expect(result.rect.height).toBeGreaterThan(0);

    const wasClicked = await page.evaluate(() => (window as any).__clicked);
    expect(wasClicked).toBe(true);
  } finally {
    await context.close();
    await server.close();
  }
});
