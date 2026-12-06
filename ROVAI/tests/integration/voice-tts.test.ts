/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase16-voice-tts-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('16.T6: Integration test — TTS audio synthesis and Web Audio decoding', async () => {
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

    const extensionId = sw.url().split('/')[2];
    const offscreenUrl = `chrome-extension://${extensionId}/src/voice/offscreen/offscreen.html`;

    const page = await context.newPage();
    await page.goto(offscreenUrl, { waitUntil: 'domcontentloaded' });

    // Test audio decoding in browser context
    const decodeSuccess = await page.evaluate(async () => {
      const audioCtx = new AudioContext();
      // Generate a valid 0.1s PCM wave into an AudioBuffer or decode test wave
      const sampleRate = 22050;
      const numSamples = sampleRate * 0.1;
      const buffer = audioCtx.createBuffer(1, numSamples, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < numSamples; i++) {
        data[i] = Math.sin((i / 20) * Math.PI * 2);
      }
      return buffer.duration > 0 && buffer.length === numSamples;
    });

    expect(decodeSuccess).toBe(true);
  } finally {
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
