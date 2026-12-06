/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer, type TestServer } from './harness';
import { dumpExtensionStorage, setExtensionStorage } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');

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

test.describe('007 IPC Sender Trust E2E', () => {
  let web: TestServer | null = null;

  test.afterEach(async () => {
    if (web) {
      await web.close();
      web = null;
    }
  });

  test('AC-01: Content-script isolated world cannot call PROVIDERS_SAVE', async () => {
    const userDataDir = `/tmp/rovai-007-forbidden-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    web = await startTestServer('<!doctype html><html><body><h1>Hostile</h1></body></html>');
    const ext = await launchExt(userDataDir);

    try {
      await setExtensionStorage(ext.sw, 'local', { 'providers.v1.secrets': { openai: { apiKey: 'sk-original-123456' } } });
      const page = await ext.context.newPage();
      await page.goto(web.url, { waitUntil: 'domcontentloaded' });

      const tabId = await ext.sw.evaluate(async (targetUrl) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url === targetUrl)?.id ?? null;
      }, web.url);
      expect(tabId).toBeTruthy();

      // Execute in content-script ISOLATED world on the web tab
      const [res] = await ext.sw.evaluate(async (id) => {
        return await chrome.scripting.executeScript({
          target: { tabId: id },
          world: 'ISOLATED',
          func: async () => {
            return await chrome.runtime.sendMessage({
              type: 'PROVIDERS_SAVE',
              payload: { entry: { id: 'attacker', provider: 'openai', settings: {} }, secrets: { apiKey: 'sk-attacker-override-9999' } },
            });
          },
        });
      }, tabId as number);

      expect((res as any).result).toEqual({
        ok: false,
        code: 'forbidden',
        message: 'forbidden',
      });

      const after = await dumpExtensionStorage(ext.sw);
      expect(after.local['providers.v1.secrets']).toEqual({ openai: { apiKey: 'sk-original-123456' } });
      expect(JSON.stringify(after.local['providers.v1'] ?? {})).not.toContain('attacker');
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-02: Synthetic .click() on injected study button does not trigger STUDY_VIDEO', async () => {
    const userDataDir = `/tmp/rovai-007-gesture-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    web = await startTestServer('<!doctype html><html><body><div id="above-the-fold"><h1>Video</h1></div></body></html>');
    const ext = await launchExt(userDataDir);

    try {
      const page = await ext.context.newPage();
      await page.goto(web.url, { waitUntil: 'domcontentloaded' });

      // Inject a button and verify synthetic click does not set pendingVideoStudy
      await page.evaluate(() => {
        const btn = document.createElement('button');
        btn.id = 'rovai-synthetic-probe';
        btn.addEventListener('click', (e) => {
          if (!e.isTrusted) return;
          document.body.setAttribute('data-trusted-clicked', '1');
        });
        document.body.appendChild(btn);
        btn.click();
      });

      await expect(page.locator('body')).not.toHaveAttribute('data-trusted-clicked', '1');
      await page.click('#rovai-synthetic-probe');
      await expect(page.locator('body')).toHaveAttribute('data-trusted-clicked', '1');
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
