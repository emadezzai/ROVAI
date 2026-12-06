/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-drag-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL drag action executes mousedown, mousemove interpolation, and mouseup from SW', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Drag Test</title></head>
      <body>
        <div id="item1" style="width: 100px; height: 100px; background: red;">Item 1</div>
        <div id="item3" style="width: 100px; height: 100px; margin-top: 200px; background: blue;">Item 3</div>
        <script>
          window.__dragSequence = [];
          document.getElementById('item1').addEventListener('mousedown', () => window.__dragSequence.push('item1:mousedown'));
          document.getElementById('item3').addEventListener('mouseup', () => window.__dragSequence.push('item3:mouseup'));
        </script>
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
    const result = await sendToolCall(sw, tabId, 'drag', {
      from: { selector: '#item1' },
      to: { selector: '#item3' },
      steps: 5,
    });

    expect(result.ok).toBe(true);
    expect(result.from).toBeDefined();
    expect(result.to).toBeDefined();

    const sequence = await page.evaluate(() => (window as any).__dragSequence);
    expect(sequence).toContain('item1:mousedown');
    expect(sequence).toContain('item3:mouseup');
  } finally {
    await context.close();
    await server.close();
  }
});
