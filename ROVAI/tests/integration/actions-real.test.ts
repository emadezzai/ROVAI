/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, getTabIdForUrl, sendToolCall } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase04-real-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('4.T10: actions on real Wikipedia search flow via SW tool calls', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Wikipedia, the free encyclopedia</title></head>
      <body>
        <div id="p-search" role="search">
          <form action="/w/index.php" id="searchform">
            <input class="cdx-search-input__input" type="search" name="search" placeholder="Search Wikipedia" />
            <button class="cdx-search-input__button" type="submit">Search</button>
          </form>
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
    await page.waitForLoadState('domcontentloaded');

    const tabId = await getTabIdForUrl(sw, '/test');

    // 1. Agent decision: click search input
    const clickResult = await sendToolCall(sw, tabId, 'click', { selector: '.cdx-search-input__input' });
    expect(clickResult.ok).toBe(true);

    // 2. Agent decision: type query into search input
    const typeResult = await sendToolCall(sw, tabId, 'type', {
      selector: '.cdx-search-input__input',
      text: 'Artificial Intelligence',
    });
    expect(typeResult.ok).toBe(true);

    const val = await page.evaluate(() => {
      const el = document.querySelector('.cdx-search-input__input') as HTMLInputElement | null;
      return el?.value ?? '';
    });
    expect(val).toBe('Artificial Intelligence');
  } finally {
    await context.close();
    await server.close();
  }
});
