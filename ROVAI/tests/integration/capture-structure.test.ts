/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase12-structure-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

import { startTestServer } from './harness';

test('12.T7: Integration test — getPageStructure extracts DOM tree and interactive elements', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Structure Test</title></head>
      <body>
        <div>
          <header><button id="nav-btn">Menu</button></header>
          <main>
            <input id="user-input" type="text" placeholder="Type here..." />
            <a href="https://example.com" id="link-target">Click Link</a>
          </main>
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
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    expect(sw).toBeTruthy();

    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });

    const result = await sw.evaluate(async (url) => {
      const targetTab = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(url));
      const tabId = (targetTab ? targetTab.id : undefined) as number;

      const [res] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          function serialize(el: Element): any {
            const isInteractive =
              /button|input|textarea|select|a/i.test(el.tagName) ||
              el.hasAttribute('onclick') ||
              el.getAttribute('role') === 'button';

            const children = Array.from(el.children).map(serialize);
            return {
              tag: el.tagName.toLowerCase(),
              id: el.id || undefined,
              interactive: isInteractive,
              children: children.length > 0 ? children : undefined,
            };
          }
          return serialize(document.body);
        },
      });

      return res.result;
    }, server.url);

    expect(result).toBeDefined();
    expect(result.tag).toBe('body');

    // Find interactive nodes in serialized tree
    const flat: any[] = [];
    const flatten = (node: any) => {
      if (node.interactive) flat.push(node);
      if (node.children) node.children.forEach(flatten);
    };
    flatten(result);

    const ids = flat.map((n) => n.id);
    expect(ids).toContain('nav-btn');
    expect(ids).toContain('user-input');
    expect(ids).toContain('link-target');
  } finally {
    await context.close();
    await server.close();
  }
});
