/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase20-key-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('20.T7: Integration test — Onboarding provider step saves the provider and fills the Chat slot', async () => {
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
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/onboarding/index.html`, {
      waitUntil: 'domcontentloaded',
    });

    // Advance to API Key step (step 2: Welcome -> Permissions -> ApiKey)
    await page.locator('[data-testid="btn-next"]').click();
    await page.waitForTimeout(100);
    await page.locator('[data-testid="btn-next"]').click();
    await page.waitForSelector('[data-testid="step-provider"]');

    // Pick MiniMax, paste a key and a model
    await page.selectOption('[data-testid="provider-select"]', 'minimax');
    await page.fill('[data-testid="secret-apiKey"]', 'sk-test-minimax-onboarding-token');
    await page.fill('[data-testid="model-input"]', 'MiniMax-M3');
    await page.locator('[data-testid="provider-save"]').click();
    await page.waitForTimeout(800);

    const hasKey = await page.evaluate(async () => {
      const local = await (chrome as any).storage.local.get(null);
      const secrets = local['providers.v1.secrets'] ?? {};
      const slots = local['providers.v1']?.slots ?? {};
      return Boolean(secrets.minimax?.apiKey) && slots.chat?.modelId === 'MiniMax-M3';
    });

    expect(hasKey).toBe(true);
  } finally {
    await context.close();
  }
});
