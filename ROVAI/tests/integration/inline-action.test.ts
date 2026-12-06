import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase07-action-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('7.T4: inline action button triggers sidecar integration and sends prompt', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Inline Action Test</title></head>
      <body>
        <div style="padding: 100px;">
          <p id="target-text">Artificial intelligence is transforming science and technology.</p>
        </div>
      </body>
    </html>
  `);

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
    const sw = await (async () => {
      let s = context.serviceWorkers()[0];
      if (!s) s = await context.waitForEvent('serviceworker', { timeout: 20_000 });
      return s;
    })();
    expect(sw).toBeTruthy();

    const swUrl = sw.url();
    const extId = swUrl.match(/chrome-extension:\/\/([a-z]+)\//)![1];

    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForTimeout(500);

    // Select text to pop up the inline assistant
    await page.evaluate(() => {
      const p = document.getElementById('target-text');
      if (!p) throw new Error('target not found');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    });

    const popover = page.locator('#rovai-inline-popover');
    await expect(popover).toBeVisible({ timeout: 5_000 });

    // Click "Ask ROVAI" button
    const askBtn = popover.locator('button[data-action="ask"]');
    await askBtn.click();

    // Popover should be hidden after action
    await expect(popover).toHaveClass(/hidden/);
    await expect(popover).toBeHidden();

    // Verify SW storage.session has BOTH currentSelection and pendingQuickAsk persisted
    await expect.poll(async () => {
      return await sw.evaluate(async () => {
        try {
          const res = (await chrome.storage.session.get(['currentSelection', 'pendingQuickAsk'])) as {
            currentSelection?: { text?: string };
            pendingQuickAsk?: { prompt?: string };
          };
          return {
            selection: res?.currentSelection?.text ?? null,
            prompt: res?.pendingQuickAsk?.prompt ?? null,
          };
        } catch {
          return { selection: null, prompt: null };
        }
      });
    }, { timeout: 5_000 }).toEqual({
      selection: expect.stringContaining('Artificial intelligence is transforming science'),
      prompt: expect.stringContaining('Artificial intelligence is transforming science'),
    });

    // Open sidecar UI to confirm it restored or received the selection & queued prompt
    const sidecarPage = await context.newPage();
    await sidecarPage.goto(`chrome-extension://${extId}/src/sidecar/index.html`);

    await sidecarPage.waitForSelector('.sidecar', { timeout: 10_000 });

    // The selection context chip or user message should be present
    const chip = sidecarPage.locator('.selection-chip, .context-chip, [data-testid="selection-chip"]');
    await expect.poll(async () => {
      const chipCount = await chip.count();
      if (chipCount > 0) return true;
      const messages = await sidecarPage.locator('.message-user').count();
      return messages > 0;
    }, { timeout: 8_000 }).toBe(true);
    if (process.env.ROVAI_SHOT_DIR) {
      await sidecarPage.screenshot({ path: resolve(process.env.ROVAI_SHOT_DIR, 'action-sidecar.png') });
    }

    // Also test dynamic inline skill button ("Explain" — .cc-inline-skill-btn):
    // mouseup inside the popover must NOT recreate/remove the button before click fires.
    await sidecarPage.close();
    await sw.evaluate(async () => {
      await chrome.storage.session.remove(['pendingQuickAsk']);
    });
    await page.evaluate(() => {
      const p = document.getElementById('target-text');
      if (!p) throw new Error('target not found');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    });
    await expect(popover).toBeVisible({ timeout: 5_000 });
    const explainBtn = popover.locator('.cc-inline-skill-btn', { hasText: 'Explain' });
    await expect(explainBtn).toBeVisible();
    await explainBtn.click();

    await expect(popover).toBeHidden({ timeout: 5_000 });
    await expect.poll(async () => {
      return await sw.evaluate(async () => {
        const res = (await chrome.storage.session.get(['pendingQuickAsk'])) as {
          pendingQuickAsk?: { skillId?: string; prompt?: string };
        };
        return res?.pendingQuickAsk ?? null;
      });
    }, { timeout: 5_000 }).toMatchObject({
      skillId: 'builtin:explain',
      prompt: expect.stringContaining('Artificial intelligence is transforming science'),
    });

  } finally {
    await context.close();
    await server.close();
  }
});
