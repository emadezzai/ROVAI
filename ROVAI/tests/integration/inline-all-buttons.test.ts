import { test, expect, chromium, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';
import { startFakeLLM, setExtensionStorage } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-inline-all-buttons-pw';

async function selectParagraph(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p = document.getElementById('target-text');
    if (!p) throw new Error('target-text not found');
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  });
  await expect(page.locator('#rovai-inline-popover')).toBeVisible({ timeout: 5_000 });
}

test('Inline popover: EVERY button works even with an NTP tab open and Sidecar closed', async () => {
  test.setTimeout(90_000);
  if (!existsSync(distDir)) {
    throw new Error('dist/ not found — run `npm run build` first.');
  }
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });

  const server = await startTestServer(`<!DOCTYPE html>
    <html dir="rtl" lang="ar">
      <head><title>Inline All Buttons Test</title></head>
      <body style="padding: 120px 60px; font-family: sans-serif; background: #f8fafc;">
        <p id="target-text" style="font-size: 18px;">Software testing verifies that an application meets its requirements.</p>
      </body>
    </html>`);
  const llm = await startFakeLLM();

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
    const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 20_000 }));
    const extId = sw.url().match(/chrome-extension:\/\/([a-z]+)\//)![1];

    await setExtensionStorage(sw, 'local', {
      'llm.apiKey': 'sk-ant-inline-test-key',
      'llm.baseUrl': llm.baseUrl,
      'llm.model': 'MiniMax-M3',
    });

    // Open an NTP tab at the same time — previously NTP connected as 'sidecar' and
    // poisoned broadcast('sidecar'), causing inline popover clicks to silently do nothing!
    const ntpPage = await context.newPage();
    await ntpPage.goto(`chrome-extension://${extId}/src/ntp/index.html`);
    await ntpPage.waitForSelector('.cc-ntp-container', { timeout: 10_000 });

    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForTimeout(400);

    const actionsToVerify: Array<{ selector: string; reply: string }> = [
      { selector: '.cc-inline-skill-btn:has-text("Explain"), button[data-action="explain"]', reply: 'شرح مبسط: اختبار البرمجيات يتأكد إن البرنامج شغال صح.' },
      { selector: '.cc-inline-skill-btn:has-text("Summarize"), button[data-action="summarize"]', reply: 'ملخص: الاختبار يضمن جودة التطبيق.' },
      { selector: '.cc-inline-skill-btn:has-text("Translate"), button[data-action="translate"]', reply: 'اختبار البرمجيات يتحقق من أن التطبيق يلبي متطلباته.' },
      { selector: 'button[data-action="ask"]', reply: 'معلومة إضافية عن اختبار البرمجيات.' },
      { selector: 'button[data-action="define"]', reply: 'تعريف Software Testing: عملية فحص البرمجيات.' },
      { selector: 'button[data-action="rewrite"]', reply: 'صياغة أوضح: يضمن اختبار البرمجيات عمل التطبيق بدقة.' },
    ];

    for (const [idx, item] of actionsToVerify.entries()) {
      const reqsBefore = llm.requests().length;
      llm.enqueueText(item.reply);
      await selectParagraph(page);
      if (idx === 0) {
        expect(await page.locator('#rovai-inline-popover').getAttribute('dir')).toBe('ltr');
        if (process.env.ROVAI_SHOT_DIR) {
          await page.screenshot({ path: `${process.env.ROVAI_SHOT_DIR}/inline-popover-redesign.png` });
        }
      }
      const btn = page.locator('#rovai-inline-popover').locator(item.selector).first();
      await expect(btn).toBeVisible({ timeout: 5_000 });
      await btn.click();

      // Popover hides immediately on click
      await expect(page.locator('#rovai-inline-popover')).toBeHidden({ timeout: 5_000 });

      // Either the instant floating inline result card renders on the page (when Chrome blocks sidePanel.open)
      // OR the Sidecar receives & sends the prompt to the LLM!
      await expect.poll(
        async () => {
          const cardVisible = await page.locator('#rovai-inline-result').isVisible().catch(() => false);
          if (cardVisible) {
            const text = (await page.locator('#rovai-inline-result .rovai-inline-result-body').textContent()) || '';
            return text.includes(item.reply);
          }
          return llm.requests().length > reqsBefore;
        },
        { timeout: 10_000 },
      ).toBe(true);

      const closeBtn = page.locator('#rovai-inline-result button[aria-label="Close"]');
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click();
      }
    }

    // Test "Remember this" button -> saves to memory + shows visible toast
    await selectParagraph(page);
    await page.locator('#rovai-inline-popover button[data-action="remember"]').click();
    await expect(page.locator('#cc-page-toast')).toContainText('Saved to ROVAI memory', { timeout: 5_000 });

    // Test "More…" button -> triggers openSidePanel or visible hint toast without throwing
    await selectParagraph(page);
    await page.locator('#rovai-inline-popover button[data-action="skills_more"]').click();
    await expect(page.locator('#rovai-inline-popover')).toBeHidden({ timeout: 5_000 });

    await page.close();
    await ntpPage.close();
  } finally {
    await context.close().catch(() => {});
    await llm.stop().catch(() => {});
    await server.close().catch(() => {});
  }
});
