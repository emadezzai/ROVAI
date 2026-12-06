/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { addMiniMaxProvider } from './provider-ui';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';
import { startTestServer, type TestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = '/tmp/rovai-005-shots';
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

test.describe('005 LLM Gateway in Background E2E', () => {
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

  test('AC-01: Sidecar suggestions originate from service worker gateway', async () => {
    const userDataDir = `/tmp/rovai-005-suggest-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    fake.enqueueText(
      JSON.stringify({
        suggestions: [
          { icon: 'spark', label: 'Key points here', prompt: 'Summarize key points' },
          { icon: 'search', label: 'Find main facts', prompt: 'Find main facts' },
        ],
      }),
    );

    const html = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/basic.html'), 'utf8');
    web = await startTestServer(html);
    const ext = await launchExt(userDataDir);

    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-gw-suggest-123456',
        'llm.baseUrl': fake.baseUrl,
      });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });

      const fixturePage = await ext.context.newPage();
      await fixturePage.goto(web.url, { waitUntil: 'domcontentloaded' });
      await fixturePage.bringToFront();

      await expect(sidecar.locator('body')).toContainText('Key points here', { timeout: 15_000 });
      await sidecar.screenshot({ path: resolve(shotDir, 'ac01-suggest.png') });

      const req = fake.lastRequest();
      expect(req).toBeTruthy();
      expect(req?.headers['x-api-key']).toBe('sk-gw-suggest-123456');
      // Request came from SW, not an http(s) web origin
      expect(req?.headers.origin ?? '').not.toMatch(/^https?:/);
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-02: Translate page via background gateway replaces DOM text and sets RTL', async () => {
    const userDataDir = `/tmp/rovai-005-translate-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();

    const html = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/basic.html'), 'utf8');
    web = await startTestServer(html);
    const ext = await launchExt(userDataDir);

    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-gw-translate-123456',
        'llm.baseUrl': fake.baseUrl,
      });

      const fixturePage = await ext.context.newPage();
      await fixturePage.goto(web.url, { waitUntil: 'domcontentloaded' });
      await fixturePage.bringToFront();

      // Queue enough Arabic strings for any extracted text nodes (parseTranslations pads/slices to batch length)
      fake.enqueueText(JSON.stringify(Array(30).fill('تمت الترجمة بنجاح')));

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });

      const tabId = await ext.sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url === targetUrl)?.id ?? null;
      }, web.url);
      expect(tabId).toBeTruthy();

      const translateRes = await sidecar.evaluate(async (id) => {
        return await chrome.runtime.sendMessage({
          type: 'LLM_TRANSLATE_PAGE',
          payload: { tabId: id },
        });
      }, tabId);
      expect((translateRes as any).ok).toBe(true);

      await expect(fixturePage.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(fixturePage.locator('body')).toContainText('تمت الترجمة بنجاح');
      await fixturePage.screenshot({ path: resolve(shotDir, 'ac02-translate.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-03: Settings Test shows the provider works (200) and rejects a bad key (401)', async () => {
    const userDataDir = `/tmp/rovai-005-testkey-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    const ext = await launchExt(userDataDir);

    try {
      const page = await ext.context.newPage();
      await page.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#model`, {
        waitUntil: 'domcontentloaded',
      });
      await addMiniMaxProvider(page, { key: 'sk-gw-testkey-123456', baseURL: `${fake.baseUrl}/v1` });
      await expect(page.locator('[data-testid="provider-minimax"]')).toContainText('••••3456');

      fake.enqueueText('pong');
      await page.click('[data-testid="provider-minimax"] button:has-text("Test")');
      await expect(page.locator('[data-testid="provider-minimax"]')).toContainText('Connection works', { timeout: 10_000 });
      await page.screenshot({ path: resolve(shotDir, 'ac03-test-key.png') });

      fake.enqueueError(401, 'authentication_error', 'Invalid key');
      await page.click('[data-testid="provider-minimax"] button:has-text("Test")');
      await expect(page.locator('[data-testid="provider-minimax"]')).toContainText('Key rejected', { timeout: 10_000 });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
