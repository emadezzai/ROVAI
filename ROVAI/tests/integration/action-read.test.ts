/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-read-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('CALL_TOOL read action extracts page URL, title, innerText, and structured DOM from SW', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Read Action Test Page</title></head>
      <body>
        <main>
          <h1>Main Title Heading</h1>
          <p>Structured article paragraph explaining DOM actions.</p>
          <button id="cta">Read More</button>
        </main>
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
    const result = await sendToolCall(sw, tabId, 'read', {});

    expect(result.ok).toBe(true);
    expect(result.content).toBeDefined();
    expect(result.content.title).toBe('Read Action Test Page');
    expect(result.content.innerText).toContain('Main Title Heading');
    expect(result.content.innerText).toContain('Structured article paragraph');
    expect(result.content.structured).toBeDefined();
    expect(result.content.structured.tag.toUpperCase()).toMatch(/BODY|HTML/);
  } finally {
    await context.close();
    await server.close();
  }
});
