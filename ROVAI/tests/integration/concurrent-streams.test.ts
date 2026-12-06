/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-006-shots';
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

test.describe('006 Per-Tab Abort & Concurrent Streams E2E', () => {
  let fake: FakeLLMServer | null = null;

  test.afterEach(async () => {
    if (fake) {
      await fake.stop();
      fake = null;
    }
  });

  test('AC-01 & AC-02: two sidecar panels stream independently and cancel A leaves B alive', async () => {
    const userDataDir = `/tmp/rovai-006-parallel-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();

    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-006-parallel-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const pageA = await ext.context.newPage();
      await pageA.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const pageB = await ext.context.newPage();
      await pageB.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });

      const inputA = pageA.locator('.message-textarea');
      const inputB = pageB.locator('.message-textarea');
      await expect(inputA).toBeVisible({ timeout: 10_000 });
      await expect(inputB).toBeVisible({ timeout: 10_000 });

      fake.enqueueText('Reply-A-one Reply-A-two Reply-A-three', { delayMs: 80 });
      fake.enqueueText('Reply-B-one Reply-B-two Reply-B-three', { delayMs: 80 });

      await inputA.fill('Ask A');
      await inputA.press('Enter');
      await inputB.fill('Ask B');
      await inputB.press('Enter');

      // Cancel A via UI stop button while B keeps streaming
      const stopA = pageA.locator('.send-button.stop');
      if (await stopA.isVisible({ timeout: 2000 }).catch(() => false)) {
        await stopA.click();
      }

      await expect(pageB.locator('body')).toContainText('Reply-B', { timeout: 10_000 });
      expect(await pageA.locator('body').innerText()).not.toContain('Reply-B');

      await pageA.screenshot({ path: resolve(shotDir, 'ac01-panel-a.png') });
      await pageB.screenshot({ path: resolve(shotDir, 'ac01-panel-b.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-04 & AC-06: 4th concurrent stream returns too-many-streams and frees after cancel', async () => {
    const userDataDir = `/tmp/rovai-006-cap-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    for (let i = 0; i < 6; i++) {
      fake.enqueueText(`Stream-${i} chunk1 chunk2`, { delayMs: 250 });
    }

    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-006-cap-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const page = await ext.context.newPage();
      await page.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForTimeout(300);

      const results = await page.evaluate(async () => {
        const r1 = await chrome.runtime.sendMessage({
          type: 'USER_ASK',
          payload: { conversationId: 'cap-1', question: 'q1' },
        });
        const r2 = await chrome.runtime.sendMessage({
          type: 'USER_ASK',
          payload: { conversationId: 'cap-2', question: 'q2' },
        });
        const r3 = await chrome.runtime.sendMessage({
          type: 'USER_ASK',
          payload: { conversationId: 'cap-3', question: 'q3' },
        });
        const r4 = await chrome.runtime.sendMessage({
          type: 'USER_ASK',
          payload: { conversationId: 'cap-4', question: 'q4' },
        });
        await chrome.runtime.sendMessage({
          type: 'USER_CANCEL',
          payload: { conversationId: 'cap-1' },
        });
        const r5 = await chrome.runtime.sendMessage({
          type: 'USER_ASK',
          payload: { conversationId: 'cap-4', question: 'q4 retry' },
        });
        return { r1, r2, r3, r4, r5 };
      });

      expect((results.r1 as { ok: boolean }).ok).toBe(true);
      expect((results.r2 as { ok: boolean }).ok).toBe(true);
      expect((results.r3 as { ok: boolean }).ok).toBe(true);
      expect(results.r4).toEqual(expect.objectContaining({ ok: false, code: 'too-many-streams' }));
      expect((results.r5 as { ok: boolean }).ok).toBe(true);

      await page.screenshot({ path: resolve(shotDir, 'ac04-cap.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
