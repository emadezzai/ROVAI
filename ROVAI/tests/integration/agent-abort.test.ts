import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase10-abort-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('10.T7: agent task abort terminates execution immediately', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Abort Test Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Testing Abort Command</h1>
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

    const contentPage = await context.newPage();
    await contentPage.goto(server.url);
    await contentPage.waitForTimeout(500);

    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extId}/src/sidecar/index.html`);
    await extPage.waitForTimeout(500);

    const result = await extPage.evaluate(async () => {
      const taskId = `abort-task-${Date.now()}`;
      const [tab] = await chrome.tabs.query({ active: true });

      // Start task asynchronously
      await chrome.runtime.sendMessage({
        type: 'START_AGENT',
        payload: {
          taskId,
          prompt: 'Execute long multi-step operation',
          activeTabId: tab?.id,
          async: true,
        },
      });

      // Issue BROWSER_TASK_STOP abort command
      const stopRes = await chrome.runtime.sendMessage({
        type: 'BROWSER_TASK_STOP',
        payload: { taskId, reason: 'User requested abort' },
      });

      // Also call STOP_AGENT directly
      const stopAgentRes = await chrome.runtime.sendMessage({
        type: 'STOP_AGENT',
        payload: { taskId, reason: 'User requested stop' },
      });

      return {
        stopRes,
        stopAgentRes,
      };
    });

    expect(result.stopRes.ok).toBe(true);
    expect(result.stopAgentRes.ok).toBe(true);
    expect(result.stopAgentRes.status).toBe('stopped');
  } finally {
    await context.close();
    await server.close();
  }
});
