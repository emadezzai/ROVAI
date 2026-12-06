import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase07-hide-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('7.T5: popover hides on deselection, click outside, or Escape', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Inline Hide Test</title></head>
      <body>
        <div id="outside-area" style="padding: 50px; background: #fafafa;">Outside Area</div>
        <div style="padding: 50px;">
          <p id="target-text">Selectable paragraph text for hide testing.</p>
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

    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForTimeout(500);

    const selectText = async () => {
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
    };

    // 1. Trigger selection -> popover shows with popover.css applied (floating, not bottom-left flow)
    await selectText();
    const popover = page.locator('#rovai-inline-popover');
    await expect(popover).toBeVisible({ timeout: 5_000 });
    await expect(popover).not.toHaveClass(/hidden/);
    const visibleStyle = await popover.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { position: cs.position, display: cs.display };
    });
    expect(visibleStyle.position).toBe('absolute');
    expect(visibleStyle.display).toBe('flex');
    // Unwanted site/editable-only actions must stay hidden on a plain non-editable page
    await expect(popover.locator('button[data-action="replace"]')).toBeHidden();
    await expect(popover.locator('button[data-action="youtube_summary"]')).toBeHidden();
    await expect(popover.locator('button[data-action="find_reviews"]')).toBeHidden();
    if (process.env.ROVAI_SHOT_DIR) {
      await page.screenshot({ path: resolve(process.env.ROVAI_SHOT_DIR, 'popover-visible.png') });
    }

    // 2. Clear selection (deselection) -> popover actually hides (not just .hidden class)
    await page.evaluate(() => {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    });
    await expect(popover).toHaveClass(/hidden/);
    await expect(popover).toBeHidden();
    if (process.env.ROVAI_SHOT_DIR) {
      await page.screenshot({ path: resolve(process.env.ROVAI_SHOT_DIR, 'popover-hidden.png') });
    }

    // 3. Select again -> popover shows -> click outside -> popover hides
    await selectText();
    await expect(popover).toBeVisible();
    await expect(popover).not.toHaveClass(/hidden/);

    await page.locator('#outside-area').click();
    await expect(popover).toHaveClass(/hidden/);
    await expect(popover).toBeHidden();

    // 4. Select again -> popover shows -> press Escape -> popover hides
    await selectText();
    await expect(popover).toBeVisible();
    await expect(popover).not.toHaveClass(/hidden/);

    await page.keyboard.press('Escape');
    await expect(popover).toHaveClass(/hidden/);
    await expect(popover).toBeHidden();

  } finally {
    await context.close();
    await server.close();
  }
});
