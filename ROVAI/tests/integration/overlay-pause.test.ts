import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase08-pause-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('8.T5: pause button toggles agent paused state and updates UI', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Overlay Pause Test</title></head>
      <body>
        <div style="padding: 40px;">
          <h1>Testing Overlay Pause</h1>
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

    // Start overlay on page from SW
    await sw.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'START_OVERLAY',
          payload: { isPaused: false, status: 'Working' },
        });
      }
    });

    const stopButton = page.locator('#cc-overlay-stop-button');
    await expect(stopButton).toBeVisible({ timeout: 5_000 });
    await expect(stopButton).toHaveText(/Pause/);
    await expect(stopButton).toHaveAttribute('aria-label', 'Pause ROVAI Assistant');

    // Click to Pause
    await stopButton.click();
    await expect(stopButton).toHaveText(/Resume/, { timeout: 5_000 });
    await expect(stopButton).toHaveAttribute('aria-label', 'Resume ROVAI Assistant');

    // Click again to Resume
    await stopButton.click();
    await expect(stopButton).toHaveText(/Pause/, { timeout: 5_000 });
    await expect(stopButton).toHaveAttribute('aria-label', 'Pause ROVAI Assistant');
  } finally {
    await context.close();
    await server.close();
  }
});
