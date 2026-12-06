/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-fill-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL fill action sets input value and triggers change event from SW', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Fill Test</title></head>
      <body>
        <form id="f">
          <input id="x" type="text" onchange="window.__changed=true" />
        </form>
        <script>window.__changed = false;</script>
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
    const result = await sendToolCall(sw, tabId, 'fill', { selector: '#x', value: 'hello' });

    expect(result.ok).toBe(true);

    const val = await page.evaluate(() => (document.getElementById('x') as HTMLInputElement).value);
    expect(val).toBe('hello');

    const changed = await page.evaluate(() => (window as any).__changed);
    expect(changed).toBe(true);
  } finally {
    await context.close();
    await server.close();
  }
});
