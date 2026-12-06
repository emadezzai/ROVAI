/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, dumpExtensionStorage, type FakeLLMServer } from './fake-llm';
import { addMiniMaxProvider } from './provider-ui';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = '/tmp/rovai-004-shots';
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

test.describe('004 API Key Single Source E2E', () => {
  let fake: FakeLLMServer | null = null;

  test.afterEach(async () => {
    if (fake) {
      await fake.stop();
      fake = null;
    }
  });

  test('AC-01: A provider saved in Settings survives browser restart and the sidecar ask carries its key to the LLM', async () => {
    const userDataDir = `/tmp/rovai-004-restart-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    // The sidecar may also fire a suggestions request first; queue enough replies that the ask still gets this text.
    for (let i = 0; i < 3; i++) fake.enqueueText('Hello from fake LLM after restart');

    try {
      // 1. Save the provider in Settings → Model & AI
      const first = await launchExt(userDataDir);
      try {
        const page = await first.context.newPage();
        await page.goto(`chrome-extension://${first.extensionId}/src/options/options.html#model`, {
          waitUntil: 'domcontentloaded',
        });
        await addMiniMaxProvider(page, { key: 'sk-e2e-restart-1234a1b2', baseURL: `${fake.baseUrl}/v1` });
        await expect(page.locator('[data-testid="provider-minimax"]')).toContainText('••••a1b2');
        await page.screenshot({ path: resolve(shotDir, 'ac01-saved.png') });
      } finally {
        await first.context.close();
      }

      // 2. Relaunch the same profile and ask in the sidecar
      const second = await launchExt(userDataDir);
      try {
        const sidecar = await second.context.newPage();
        await sidecar.goto(`chrome-extension://${second.extensionId}/src/sidecar/index.html`, {
          waitUntil: 'domcontentloaded',
        });
        const input = sidecar.locator('.message-textarea');
        await expect(input).toBeVisible({ timeout: 10_000 });
        // The sidecar checks provider status on mount; ask only once that check has had time to land.
        await sidecar.waitForTimeout(1000);
        await input.fill('Say hello');
        await input.press('Enter');

        await expect(sidecar.locator('body')).toContainText('Hello from fake LLM after restart', {
          timeout: 15_000,
        });
        await sidecar.screenshot({ path: resolve(shotDir, 'ac01-restart.png') });
        expect(fake.lastRequest()?.headers['x-api-key']).toBe('sk-e2e-restart-1234a1b2');
      } finally {
        await second.context.close();
      }
    } finally {
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-02: Legacy sync.settings.apiKey migrates to local and is removed from sync', async () => {
    const userDataDir = `/tmp/rovai-004-sync-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);

    try {
      // Seed legacy sync settings + reset schemaVersion to 1
      await setExtensionStorage(ext.sw, 'sync', {
        settings: { apiKey: 'sk-legacy-sync-9999', model: 'MiniMax-M3' },
      });
      await setExtensionStorage(ext.sw, 'local', { schemaVersion: 1 });
      await ext.sw.evaluate(async () => {
        await chrome.storage.local.remove('llm.apiKey');
      });

      const before = await dumpExtensionStorage(ext.sw);
      expect((before.sync.settings as any)?.apiKey).toBe('sk-legacy-sync-9999');
      await ext.context.close();

      // Relaunch same userDataDir so SW boots fresh and runs bootMigration
      const relaunched = await launchExt(userDataDir);
      try {
        await expect
          .poll(async () => (await dumpExtensionStorage(relaunched.sw)).local['schemaVersion'], {
            timeout: 10_000,
          })
          .toBe(2);
        const after = await dumpExtensionStorage(relaunched.sw);
        expect(after.local['llm.apiKey']).toBe('sk-legacy-sync-9999');
        expect(after.local['schemaVersion']).toBe(2);
        expect((after.sync.settings as any)?.apiKey).toBeUndefined();
      } finally {
        await relaunched.context.close();
      }
    } finally {
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-04: Settings shows the last four characters only and no IPC response leaks the full key', async () => {
    const userDataDir = `/tmp/rovai-004-masked-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);
    const fullKey = 'sk-masked-secret-9876x4y9';

    try {
      const page = await ext.context.newPage();
      await page.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#model`, {
        waitUntil: 'domcontentloaded',
      });
      await addMiniMaxProvider(page, { key: fullKey });
      await expect(page.locator('[data-testid="provider-minimax"]')).toContainText('••••x4y9');
      expect(await page.locator('body').innerText()).not.toContain(fullKey);

      const replies = await page.evaluate(async () => [
        await chrome.runtime.sendMessage({ type: 'PROVIDERS_GET' }),
        await chrome.runtime.sendMessage({ type: 'SETTINGS_API_KEY_STATUS' }),
      ]);
      expect(JSON.stringify(replies)).not.toContain(fullKey);
      expect(replies[1]).toEqual({ ok: true, data: { configured: true, last4: null } });

      await page.screenshot({ path: resolve(shotDir, 'ac04-masked.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-06: Removing the provider deletes its secret and the sidecar asks for a provider', async () => {
    const userDataDir = `/tmp/rovai-004-remove-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);

    try {
      const page = await ext.context.newPage();
      await page.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#model`, {
        waitUntil: 'domcontentloaded',
      });
      await addMiniMaxProvider(page, { key: 'sk-to-remove-1234abcd' });
      await page.click('[data-testid="remove-minimax"]');
      await expect(page.locator('[data-testid="providers-empty"]')).toBeVisible();

      const dump = await dumpExtensionStorage(ext.sw);
      expect(JSON.stringify(dump)).not.toContain('sk-to-remove-1234abcd');
      expect((dump.local['providers.v1'] as any).entries).toEqual([]);

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });
      await input.fill('Hello without a provider');
      await input.press('Enter');

      await expect(sidecar.locator('body')).toContainText(/AI provider required|مطلوب مزود ذكاء اصطناعي/, {
        timeout: 10_000,
      });
      await sidecar.screenshot({ path: resolve(shotDir, 'ac06-remove.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
