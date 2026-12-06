import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase08-status-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('8.T6: overlay status updates dynamically reflects agent activity', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Overlay Status Test</title></head>
      <body>
        <div style="padding: 40px;">
          <h1>Testing Overlay Status Updates</h1>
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

    // 1. Mount overlay with Searching from SW
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'START_OVERLAY',
          payload: { isPaused: false, status: 'Searching' },
        });
      }
    });

    const statusPill = page.locator('#cc-status-pill');
    await expect(statusPill).toBeVisible({ timeout: 5_000 });
    await expect(statusPill).toHaveText(/Searching/);

    // 2. Update to Thinking (must have pulse animation)
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'OVERLAY_TASK_STATUS_UPDATE',
          payload: { status: 'Thinking' },
        });
      }
    });
    await expect(statusPill).toHaveText(/Thinking/);
    await expect(statusPill).toHaveClass(/cc-pulse/);

    // 3. Update to Reading
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'OVERLAY_TASK_STATUS_UPDATE',
          payload: { status: 'Reading' },
        });
      }
    });
    await expect(statusPill).toHaveText(/Reading/);
    await expect(statusPill).not.toHaveClass(/cc-pulse/);

    // 4. Update to Done
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'OVERLAY_TASK_STATUS_UPDATE',
          payload: { status: 'Done' },
        });
      }
    });
    await expect(statusPill).toHaveText(/Done/);
  } finally {
    await context.close();
    await server.close();
  }
});
