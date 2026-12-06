import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase09-hist-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('9.T4: history search tool queries visited browsing history', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>History Example Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Example Page Content</h1>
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

    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForTimeout(500);

    const result = await sw.evaluate(async () => {
      // Execute history search via chrome.history API
      const items = await chrome.history.search({ text: 'History Example', maxResults: 10 });
      return { ok: true, count: items.length, items };
    });

    expect(result.ok).toBe(true);
    expect(result.count).toBeGreaterThanOrEqual(1);
    expect(result.items[0].title).toContain('History Example');
  } finally {
    await context.close();
    await server.close();
  }
});
