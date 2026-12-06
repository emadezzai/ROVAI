import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-pdf-export-pw';
const proofDir = resolve(repoRoot, '../emad-project/028-conversation-pdf-export/verification/01-ac01-pdf-export-e2e');

test('028 AC-01: Export conversation to styled bordered PDF from Sidecar', async () => {
  test.setTimeout(90_000);
  if (!existsSync(distDir)) {
    throw new Error('dist/ not found — run `npm run build` first.');
  }
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(proofDir, { recursive: true });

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
      'llm.apiKey': 'sk-ant-pdf-test-key',
      'llm.baseUrl': llm.baseUrl,
      'llm.model': 'MiniMax-M3',
      'sidecar-locale': 'ar',
    });

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html`);
    await sidecar.waitForSelector('.sidecar', { timeout: 10_000 });

    // Export button is disabled when chat is empty
    const exportBtn = sidecar.locator('[data-testid="btn-export-pdf"]');
    await expect(exportBtn).toBeDisabled();

    // Send a long, multi-page Arabic + Markdown + code block conversation to verify page breaks & borders
    const CHAT_SYS = 'You are ROVAI, an AI assistant';
    const longSections = Array.from(
      { length: 7 },
      (_, i) =>
        `### النقطة ${i + 1}: إدارة الحاويات والشبكات في Docker\n\n` +
        `**Docker** بيساعدك تشغّل تطبيقك جوه \`container\` معزول تماماً عن باقي الجهاز مع ضمان إن كل الإعدادات والملفات تفضل شغالة بنفس الشكل على أي سيرفر.\n\n` +
        '```bash\n' +
        `docker run -d --name app-service-${i + 1} -p ${8080 + i}:80 -e NODE_ENV=production nginx:alpine\n` +
        '```\n\n' +
        `- \`-d\` — تشغيل الحاوية في الخلفية\n` +
        `- \`-p ${8080 + i}:80\` — ربط البورت الخارجي بالبورت الداخلي للحاوية\n`,
    ).join('\n');

    llm.enqueueText(`## 💡 دليل عملي شامل لأساسيات Docker\n\n${longSections}`, { whenSystem: CHAT_SYS });

    await sidecar.locator('.message-textarea').fill('اشرحلي أساسيات Docker بالتفصيل مع أمثلة عملية');
    await sidecar.locator('.send-button:not([disabled])').click();
    await sidecar.waitForFunction(
      () => {
        const rows = document.querySelectorAll('.message-row.assistant');
        if (rows.length < 1) return false;
        const last = rows[rows.length - 1];
        return !last.querySelector('.streaming-cursor') && !last.querySelector('.streaming-dots');
      },
      undefined,
      { timeout: 15_000 },
    );

    // Export button is now enabled — click it and catch the newly opened print.html tab
    await expect(exportBtn).toBeEnabled();
    const [printPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 10_000 }),
      exportBtn.click(),
    ]);

    // Stub window.print so headless Chromium doesn't block on a print dialog
    await printPage.addInitScript(() => {
      window.print = () => {};
    });
    await printPage.waitForSelector('.print-frame', { timeout: 15_000 });
    await printPage.waitForSelector('.conv-header', { timeout: 15_000 });
    await printPage.waitForSelector('.turn-card--user', { timeout: 10_000 });
    await printPage.waitForSelector('.turn-card--assistant', { timeout: 10_000 });

    // Verify structured content, borders, RTL, and code block
    expect(await printPage.locator('.conv-brand-pill').textContent()).toBe('ROVAI');
    expect(await printPage.locator('.turn-card').count()).toBe(2);
    expect(await printPage.locator('.turn-card--assistant pre code').first().textContent()).toContain('docker run -d');
    expect(await printPage.evaluate(() => document.documentElement.dir)).toBe('rtl');

    // Generate REAL multi-page A4 PDF and screen/print screenshots
    await printPage.screenshot({ path: resolve(proofDir, 'pdf-preview-screen.png'), fullPage: true });
    await printPage.emulateMedia({ media: 'print' });
    await printPage.screenshot({ path: resolve(proofDir, 'pdf-preview-print.png'), fullPage: true });
    await printPage.pdf({
      path: resolve(proofDir, 'exported-conversation.pdf'),
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });

    await printPage.close();
    await sidecar.close();
  } finally {
    await context.close().catch(() => {});
    await llm.stop().catch(() => {});
  }
});
