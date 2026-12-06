import { test, expect, chromium, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, rmSync, mkdirSync } from 'node:fs';

// 003 — NTP and sidecar histories must be separated: each surface lists only
// its own conversations (ntp-* ids vs everything else).

const distDir = resolve(process.cwd(), 'dist');
const userDataDir = '/tmp/rovai-003-surface-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

async function launch(): Promise<{ context: BrowserContext; extensionId: string }> {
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
  return { context, extensionId: sw.url().split('/')[2] };
}

async function seedConversations(page: Page) {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('rovai', 3);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('conversations', 'readwrite');
    const put = (id: string, title: string) =>
      tx.objectStore('conversations').put({
        id,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        pinned: false,
        messages: [{ id: `${id}-m0`, role: 'user', content: title, timestamp: 1 }],
      });
    put('ntp-live-1', 'NTP THREAD MARKER');
    put('conv-live-1', 'SIDECAR THREAD MARKER');
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
}

test.describe('surface separation (003)', () => {
  test('NTP sidebar lists only ntp-* conversations', async () => {
    const { context, extensionId } = await launch();
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/ntp/index.html`);
    await seedConversations(page);
    await page.reload();

    const sidebar = page.locator('.cc-ntp-sidebar');
    await expect(sidebar.locator('.cc-ntp-sidebar-item')).toHaveCount(1);
    await expect(sidebar).toContainText('NTP THREAD MARKER');
    await expect(sidebar).not.toContainText('SIDECAR THREAD MARKER');
    await page.screenshot({ path: 'test-results/003-ntp-sidebar.png' });
    await context.close();
  });

  test('sidecar history lists only non-ntp conversations', async () => {
    const { context, extensionId } = await launch();
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/ntp/index.html`);
    await seedConversations(page);

    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${extensionId}/src/sidecar/index.html`);
    await panel.locator('button[aria-label="Conversation history"]').click();

    const drawer = panel.locator('.history-panel');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('.history-item')).toHaveCount(1);
    await expect(drawer).toContainText('SIDECAR THREAD MARKER');
    await expect(drawer).not.toContainText('NTP THREAD MARKER');
    await panel.screenshot({ path: 'test-results/003-sidecar-drawer.png' });
    await context.close();
  });
});
