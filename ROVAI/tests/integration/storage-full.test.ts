/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase14-storage-full-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('14.T7: Integration test — full save, retrieve, and sync storage in Chromium extension', async () => {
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
    const ntpUrl = `chrome-extension://${extensionId}/src/ntp/index.html`;

    const page = await context.newPage();
    await page.goto(ntpUrl, { waitUntil: 'domcontentloaded' });

    // Test storage operations inside the real extension origin
    const result = await page.evaluate(async () => {
      // 1. Sync storage settings
      await chrome.storage.sync.set({
        settings: {
          model: 'MiniMax-M3-Pro',
          theme: 'dark',
          sidecarPosition: 'right',
        },
      });

      const syncRes = await chrome.storage.sync.get('settings');

      // 2. Real IndexedDB storage in extension origin
      const db: IDBDatabase = await new Promise((resolve, reject) => {
        const req = indexedDB.open('rovai', 1);
        req.onupgradeneeded = (e: any) => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains('conversations')) {
            d.createObjectStore('conversations', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      const conversation = {
        id: 'conv_integration_01',
        title: 'Deep Research Session',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [
          { id: 'm1', role: 'user', content: 'What is the speed of light?' },
          { id: 'm2', role: 'assistant', content: 'Approximately 299,792,458 m/s.' },
        ],
        pinned: true,
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('conversations', 'readwrite');
        tx.objectStore('conversations').put(conversation);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      const loaded = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('conversations', 'readonly');
        const req = tx.objectStore('conversations').get('conv_integration_01');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      return {
        syncSettings: syncRes.settings,
        idbConversation: loaded,
      };
    });

    const settings = result.syncSettings as any;
    expect(settings.model).toBe('MiniMax-M3-Pro');
    expect(settings.theme).toBe('dark');
    expect(settings.tier).toBe('pro');

    expect(result.idbConversation).not.toBeNull();
    expect(result.idbConversation.id).toBe('conv_integration_01');
    expect(result.idbConversation.messages.length).toBe(2);
  } finally {
    await context.close();
  }
});
