import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase07-show-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('7.T3: popover shows on text selection', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Inline Popover Test</title></head>
      <body>
        <div style="padding: 100px;">
          <p id="target-text">The mitochondria is the powerhouse of the cell.</p>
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

    // Wait for content script to initialize
    await page.waitForTimeout(500);

    // Trigger text selection
    await page.evaluate(() => {
      const p = document.getElementById('target-text');
      if (!p) throw new Error('target paragraph not found');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    });

    // Wait for popover to be injected and visible
    const popover = page.locator('#rovai-inline-popover');
    await expect(popover).toBeVisible({ timeout: 5_000 });
    await expect(popover).not.toHaveClass(/hidden/);

    // Check that all 4 buttons are present
    const buttons = popover.locator('button');
    await expect(buttons).toHaveCount(4);

    const askBtn = popover.locator('button[data-action="ask"]');
    await expect(askBtn).toHaveText('Ask ROVAI');

    const summarizeBtn = popover.locator('button[data-action="summarize"]');
    await expect(summarizeBtn).toHaveText('Summarize');

    const explainBtn = popover.locator('button[data-action="explain"]');
    await expect(explainBtn).toHaveText('Explain');

    const rewriteBtn = popover.locator('button[data-action="rewrite"]');
    await expect(rewriteBtn).toHaveText('Rewrite');
  } finally {
    await context.close();
    await server.close();
  }
});
