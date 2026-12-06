import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-sidecar-opens-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\` before integration tests.`);
}

rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('5.T4: sidecar panel loads, mounts React app, and displays header + empty state', async () => {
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

  const consoleErrors: string[] = [];
  context.on('weberror', (err) => consoleErrors.push(err.error().message));

  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    }
    expect(sw).toBeTruthy();

    const swUrl = sw.url();
    const extIdMatch = swUrl.match(/chrome-extension:\/\/([a-z]+)\//);
    expect(extIdMatch).toBeTruthy();
    const extId = extIdMatch![1];

    const page = await context.newPage();
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Navigate to the built sidecar html page
    const sidecarUrl = `chrome-extension://${extId}/src/sidecar/index.html`;
    await page.goto(sidecarUrl);

    // Verify .sidecar is mounted
    const sidecarRoot = await page.waitForSelector('.sidecar', { timeout: 10_000 });
    expect(sidecarRoot).toBeTruthy();

    // Verify header brand "ROVAI"
    const headerTitle = await page.textContent('.brand-title');
    expect(headerTitle).toContain('ROVAI');

    // Verify EmptyState is shown initially
    const emptyTitle = await page.waitForSelector('.empty-title', { timeout: 5_000 });
    const emptyText = await emptyTitle.textContent();
    expect(emptyText).toContain('Where knowledge begins');

    // Verify suggestion chips are present
    const chips = await page.$$('.suggestion-chip');
    expect(chips.length).toBe(4);

    // Verify input textarea is available
    const textarea = await page.$('.message-textarea');
    expect(textarea).toBeTruthy();

    expect(consoleErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
