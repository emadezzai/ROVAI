import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase08-show-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('8.T4: overlay shows animated border, base, stop button, and status pill', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Overlay Show Test</title></head>
      <body>
        <div style="padding: 40px;">
          <h1>Testing Overlay UI</h1>
          <p id="content-para">Content for overlay inspection.</p>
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
    await page.goto(server.url, { waitUntil: 'load' });
    await page.bringToFront();
    await page.waitForTimeout(1000);

    // 1. From SW: trigger START_OVERLAY to the active tab
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'START_OVERLAY',
          payload: { isPaused: false, status: 'Thinking' },
        });
      }
    });

    const border = page.locator('#cc-overlay-border');
    await expect(border).toBeAttached({ timeout: 5_000 });
    await expect(border).toHaveClass(/active/);

    const stopButton = page.locator('#cc-overlay-stop-button');
    await expect(stopButton).toBeVisible({ timeout: 5_000 });
    await expect(stopButton).toHaveText(/Pause/);

    const statusPill = page.locator('#cc-status-pill');
    await expect(statusPill).toBeVisible({ timeout: 5_000 });
    await expect(statusPill).toHaveText(/Thinking/);

    // 2. Standalone overlay HTML view verification
    const extId = sw.url().split('/')[2];
    const overlayPage = await context.newPage();
    await overlayPage.goto(`chrome-extension://${extId}/src/overlay/index.html`);
    await overlayPage.waitForTimeout(500);

    await expect(overlayPage.locator('#cc-overlay-border')).toBeAttached({ timeout: 5_000 });
    await expect(overlayPage.locator('#cc-overlay-stop-button')).toBeVisible({ timeout: 5_000 });
  } finally {
    await context.close();
    await server.close();
  }
});
