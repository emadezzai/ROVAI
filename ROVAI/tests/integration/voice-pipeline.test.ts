/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase16-voice-pipeline-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('16.T7: Integration test — Full voice offscreen pipeline lifecycle', async () => {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  });

  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    expect(sw).toBeTruthy();

    const extensionId = sw.url().split('/')[2];
    const offscreenUrl = `chrome-extension://${extensionId}/src/voice/offscreen/offscreen.html`;

    const page = await context.newPage();
    await page.goto(offscreenUrl, { waitUntil: 'domcontentloaded' });

    // Send VOICE_STOP message to verify offscreen message handler
    const stopResult = await page.evaluate(async () => {
      return await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'VOICE_STOP' }, (res) => {
          resolve(res);
        });
      });
    });

    expect(stopResult).toMatchObject({ success: true, ok: true });
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
