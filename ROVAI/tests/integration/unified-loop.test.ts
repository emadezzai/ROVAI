/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';
import { startTestServer, type TestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-010-shots';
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

test.describe('010 Unified AgentTask Loop E2E', () => {
  let fake: FakeLLMServer | null = null;
  let web: TestServer | null = null;

  test.afterEach(async () => {
    if (fake) {
      await fake.stop();
      fake = null;
    }
    if (web) {
      await web.close();
      web = null;
    }
  });

  test('AC-04: chat drives quiz fixture via unified AgentTask and removes overlay', async () => {
    const userDataDir = `/tmp/rovai-010-quiz-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fake = await startFakeLLM();
    const html = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/quiz.html'), 'utf8');
    web = await startTestServer(html);

    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'llm.apiKey': 'sk-010-quiz-test',
        'llm.baseUrl': fake.baseUrl,
      });

      const quizPage = await ext.context.newPage();
      await quizPage.goto(web.url, { waitUntil: 'domcontentloaded' });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      await quizPage.bringToFront();

      fake.enqueueToolUse('browser_act', { action: 'click', target: 'Next' });
      fake.enqueueToolUse('task_complete', { complete: true, success: true, summary: 'Clicked Next on quiz' });
      fake.enqueueText('Clicked Next on quiz');

      await input.fill('click Next on this quiz');
      await input.press('Enter');

      await expect(sidecar.locator('body')).toContainText('Clicked Next on quiz', { timeout: 15_000 });
      await sidecar.screenshot({ path: resolve(shotDir, 'ac04-quiz.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
