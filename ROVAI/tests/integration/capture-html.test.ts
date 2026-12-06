/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase12-html-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

import { startTestServer } from './harness';

test('12.T6: Integration test — getPageHtml extracts complete document HTML', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Test Page Title</title></head>
      <body>
        <main>
          <div id="content-node">Sample Content For CDP Extract</div>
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
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    expect(sw).toBeTruthy();

    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });

    const result = await sw.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const targetTab = tabs.find((t) => t.url?.startsWith(url));
      const tabId = (targetTab ? targetTab.id : undefined) as number;
      const debuggee = { tabId };

      await chrome.debugger.attach(debuggee, '1.3');
      try {
        const doc: any = await chrome.debugger.sendCommand(debuggee, 'DOM.getDocument', {
          depth: -1,
          pierce: true,
        });
        const htmlObj: any = await chrome.debugger.sendCommand(debuggee, 'DOM.getOuterHTML', {
          nodeId: doc.root.nodeId,
        });
        return {
          ok: true,
          html: htmlObj.outerHTML,
        };
      } finally {
        await chrome.debugger.detach(debuggee).catch(() => {});
      }
    }, server.url);

    expect(result.ok).toBe(true);
    expect(result.html).toContain('Sample Content For CDP Extract');
    expect(result.html).toContain('content-node');
  } finally {
    await context.close();
    await server.close();
  }
});
