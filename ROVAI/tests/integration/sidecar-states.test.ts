/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-011-shots';
mkdirSync(shotDir, { recursive: true });

if (!existsSync(distDir)) {
  throw new Error('dist/ not found — run `npm run build`');
}

async function launchExt(userDataDir: string): Promise<{ context: BrowserContext; sw: Worker; extensionId: string }> {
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
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
  const extensionId = sw.url().split('/')[2];
  return { context, sw, extensionId };
}

test.describe('011 Sidecar Regression States', () => {
  let fake: FakeLLMServer | null = null;

  test.afterEach(async () => {
    if (fake) {
      await fake.stop();
      fake = null;
    }
  });

  test('AC-04: renders empty, answer, and history drawer states cleanly', async () => {
    const userDataDir = `/tmp/rovai-011-states-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-011-states-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });
      await sidecar.screenshot({ path: resolve(shotDir, 'state-empty.png') });

      fake.enqueueText('Regression-answer-ok');
      await input.fill('Hello state');
      await input.press('Enter');
      await expect(sidecar.locator('body')).toContainText('Regression-answer-ok', { timeout: 10_000 });
      await sidecar.screenshot({ path: resolve(shotDir, 'state-answer.png') });

      // Open history drawer via Cmd/Ctrl+H or header button
      const historyBtn = sidecar.locator('button[title*="History"], button[aria-label*="History"], .header-icon-btn').first();
      if (await historyBtn.isVisible().catch(() => false)) {
        await historyBtn.click();
        await sidecar.waitForTimeout(200);
      }
      await sidecar.screenshot({ path: resolve(shotDir, 'state-history.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
