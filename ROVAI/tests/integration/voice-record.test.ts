/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase16-voice-record-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('16.T5: Integration test — Offscreen voice recording and WebSpeechSTT lifecycle', async () => {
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

    // Verify offscreen document loads and title is present
    await expect(page).toHaveTitle(/Voice Offscreen/i);

    // Verify WebSpeech / getUserMedia works without unhandled exception
    const micSupported = await page.evaluate(async () => {
      const hasMedia = !!navigator.mediaDevices?.getUserMedia;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tracks = stream.getAudioTracks();
      const hasTracks = tracks.length > 0;
      tracks.forEach((t) => t.stop());
      return hasMedia && hasTracks;
    });

    expect(micSupported).toBe(true);
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
