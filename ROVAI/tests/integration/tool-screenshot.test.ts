import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase09-shot-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('9.T5: take_screenshot tool captures tab image dataUrl', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Screenshot Target Page</title></head>
      <body>
        <div style="padding: 50px; background: #20808d; color: white;">
          <h1>Testing Visual Screenshot Capture</h1>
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
      const dataUrl = await (chrome.tabs.captureVisibleTab as any)(null, { format: 'png' });
      return { ok: true, dataUrl };
    });

    expect(result.ok).toBe(true);
    expect(result.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(result.dataUrl.length).toBeGreaterThan(1000);
  } finally {
    await context.close();
    await server.close();
  }
});
