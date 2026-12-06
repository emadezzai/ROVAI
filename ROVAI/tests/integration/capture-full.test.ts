/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase12-full-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('12.T5: Integration test — full page screenshot capture via debugger protocol', async () => {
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
    await page.setContent(`
      <div style="height: 3000px; background: linear-gradient(to bottom, red, blue);">
        <h1>Header</h1>
        <p style="margin-top: 2500px;">Footer</p>
      </div>
    `);

    const result = await sw.evaluate(async () => {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabId = (activeTab ? activeTab.id : undefined) as number;
      const debuggee = { tabId };

      await chrome.debugger.attach(debuggee, '1.3');

      try {
        const metrics: any = await chrome.debugger.sendCommand(debuggee, 'Page.getLayoutMetrics');
        const width = Math.ceil(metrics?.contentSize?.width || 1280);
        const height = Math.ceil(metrics?.contentSize?.height || 2000);

        await chrome.debugger.sendCommand(debuggee, 'Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });

        const shot: any = await chrome.debugger.sendCommand(debuggee, 'Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
        });

        return {
          ok: true,
          width,
          height,
          hasData: Boolean(shot?.data),
        };
      } finally {
        await chrome.debugger.sendCommand(debuggee, 'Emulation.clearDeviceMetricsOverride').catch(() => {});
        await chrome.debugger.detach(debuggee).catch(() => {});
      }
    });

    expect(result.ok).toBe(true);
    expect(result.hasData).toBe(true);
    expect(result.height).toBeGreaterThanOrEqual(2500);
  } finally {
    await context.close();
  }
});
