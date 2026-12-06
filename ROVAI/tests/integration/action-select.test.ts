/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-select-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL select action selects option by value and fires change event from SW', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Select Test</title></head>
      <body>
        <select id="s" onchange="window.__selectedVal = this.value">
          <option value="A">Option A</option>
          <option value="B">Option B</option>
        </select>
        <script>window.__selectedVal = null;</script>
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
    const result = await sendToolCall(sw, tabId, 'select', { selector: '#s', value: 'B' });

    expect(result.ok).toBe(true);
    expect(result.selected).toBe('B');

    const val = await page.evaluate(() => (document.getElementById('s') as HTMLSelectElement).value);
    expect(val).toBe('B');

    const selectedVal = await page.evaluate(() => (window as any).__selectedVal);
    expect(selectedVal).toBe('B');
  } finally {
    await context.close();
    await server.close();
  }
});
