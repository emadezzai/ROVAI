import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase02-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\` before integration tests.`);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('SW loads, registers, and the built bundle includes the router/handlers', async () => {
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
    const page = await context.newPage();
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('about:blank');

    const sw = await (async () => {
      let s = context.serviceWorkers()[0];
      if (!s) s = await context.waitForEvent('serviceworker', { timeout: 20_000 });
      return s;
    })();
    expect(sw).toBeTruthy();

    // Inspect the SW URL — must be the @crxjs service-worker-loader entry.
    const swUrl = sw.url();
    expect(swUrl).toMatch(/chrome-extension:\/\/[a-z]+\/service-worker-loader\.js$/);

    // Independent verification: dist/assets/sw.ts-*.js contains our handlers.
    // (Playwright can't fetch chrome-extension:// assets from outside, so we
    // do this from the test process via fs.)
    const fs = await import('node:fs/promises');
    const distAssets = await fs.readdir(resolve(distDir, 'assets'));
    const swBundle = distAssets.find((n) => /^sw\.ts-.*\.js$/.test(n));
    expect(swBundle).toBeDefined();
    const swText = await fs.readFile(resolve(distDir, 'assets', swBundle!), 'utf8');
    expect(swText).toContain('service worker loaded');
    expect(swText).toMatch(/handlers\/(page-action|chat|tab)/);

    expect(consoleErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
