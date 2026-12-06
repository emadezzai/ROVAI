/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';
import { startTestServer, killServiceWorker, waitForNewServiceWorker, type TestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-009-shots';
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

test.describe('009 Persist Runtime State & SW Lifecycle E2E', () => {
  let fake: FakeLLMServer | null = null;
  let web: TestServer | null = null;

  test.afterEach(async () => {
    if (fake) {
      await fake.stop();
      fake = null;
    }
    if (web) {
      await web.close();
      web = null;
    }
  });

  test('T-01: killServiceWorker resets SW module state', async () => {
    const userDataDir = `/tmp/rovai-009-probe-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);
    try {
      await ext.sw.evaluate(() => {
        (self as unknown as { __probe?: string }).__probe = 'alive';
      });
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });

      await killServiceWorker(ext.context);
      await sidecar.evaluate(() => chrome.runtime.sendMessage({ type: 'PING' }));
      const sw2 = await waitForNewServiceWorker(ext.context);
      const probeAfter = await sw2.evaluate(() => (self as unknown as { __probe?: string }).__probe ?? null);
      expect(probeAfter).toBeNull();
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-01: chat context survives SW kill via IndexedDB without payload.history', async () => {
    const userDataDir = `/tmp/rovai-009-ctx-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-009-ctx-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      fake.enqueueText('First-answer-alpha');
      await input.fill('Remember secret-word-blue');
      await input.press('Enter');
      await expect(sidecar.locator('body')).toContainText('First-answer-alpha', { timeout: 10_000 });
      // Allow sidecar's 700ms autosave debounce to flush turn 1 to IndexedDB
      await sidecar.waitForTimeout(900);

      // Kill SW and wake it up
      await killServiceWorker(ext.context);
      await sidecar.evaluate(() => chrome.runtime.sendMessage({ type: 'PING' }));
      await waitForNewServiceWorker(ext.context);

      fake.enqueueText('Second-answer-beta');
      await input.fill('What was the secret word?');
      await input.press('Enter');
      await expect(sidecar.locator('body')).toContainText('Second-answer-beta', { timeout: 10_000 });

      // Assert fake LLM saw turn-1 text in messages
      const chatReqs = fake.requests().filter((r) => JSON.stringify(r.body).includes('What was the secret word?'));
      expect(chatReqs.length).toBeGreaterThan(0);
      expect(JSON.stringify(chatReqs[chatReqs.length - 1].body)).toContain('Remember secret-word-blue');

      await sidecar.screenshot({ path: resolve(shotDir, 'ac01-context.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-02 & AC-05: orphan overlay removed after SW kill and storage.session stays clean', async () => {
    const userDataDir = `/tmp/rovai-009-overlay-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const html = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/basic.html'), 'utf8');
    web = await startTestServer(html);
    const ext = await launchExt(userDataDir);
    try {
      const page = await ext.context.newPage();
      await page.goto(web.url, { waitUntil: 'domcontentloaded' });

      const tabId = await ext.sw.evaluate(async () => {
        const tabs = await chrome.tabs.query({});
        const found = tabs.find((t) => t.url?.includes('/test'));
        if (found?.id) {
          await chrome.storage.session.set({
            [`overlay:${found.id}`]: { owner: 'dead-conv-xyz', createdAt: Date.now() },
          });
        }
        return found?.id ?? null;
      });
      expect(tabId).not.toBeNull();

      const beforeSession = await ext.sw.evaluate(() => chrome.storage.session.get(null));
      expect(beforeSession[`overlay:${tabId}`]).toBeDefined();

      await killServiceWorker(ext.context);
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      await sidecar.evaluate(() => chrome.runtime.sendMessage({ type: 'PING' }));
      const sw2 = await waitForNewServiceWorker(ext.context);
      await page.waitForTimeout(500);

      const afterSession = await sw2.evaluate(() => chrome.storage.session.get(null));
      expect(afterSession[`overlay:${tabId}`]).toBeUndefined();

      const serialized = JSON.stringify(afterSession);
      expect(serialized).not.toContain('data:image');
      expect(serialized.length).toBeLessThan(1_000_000);

      await page.screenshot({ path: resolve(shotDir, 'ac02-unlocked.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-03: interrupted stream shows stream-interrupted banner with working Retry', async () => {
    const userDataDir = `/tmp/rovai-009-interrupted-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-009-int-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      // Enqueue slow reply so we can kill SW mid-stream
      fake.enqueueText('Partial-before-kill', { delayMs: 800 });
      await input.fill('Question to interrupt');
      await input.press('Enter');
      await sidecar.waitForTimeout(150);

      await killServiceWorker(ext.context);
      await sidecar.evaluate(() => chrome.runtime.sendMessage({ type: 'PING' }));
      await waitForNewServiceWorker(ext.context);

      // Should show interrupted banner + Retry button
      await expect(sidecar.locator('[data-testid="stream-interrupted"]')).toBeVisible({ timeout: 10_000 });
      await sidecar.screenshot({ path: resolve(shotDir, 'ac03-interrupted.png') });

      fake.enqueueText('Recovered-after-retry');
      await sidecar.locator('[data-testid="stream-retry"]').click();
      await expect(sidecar.locator('body')).toContainText('Recovered-after-retry', { timeout: 10_000 });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
