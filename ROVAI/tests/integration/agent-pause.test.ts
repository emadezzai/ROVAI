import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase10-pause-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('10.T6: agent pause and resume toggles task status', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Pause Resume Test Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Testing Pause / Resume Loop</h1>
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
      const taskId = `pause-task-${Date.now()}`;
      const [tab] = await chrome.tabs.query({ active: true });

      // Start task asynchronously
      await chrome.runtime.sendMessage({
        type: 'START_AGENT',
        payload: {
          taskId,
          prompt: 'Inspect current page elements',
          activeTabId: tab?.id,
          model: 'mock',
          async: true,
        },
      });

      // Pause task via BROWSER_TASK_PAUSE_RESUME
      const pauseRes = await chrome.runtime.sendMessage({
        type: 'BROWSER_TASK_PAUSE_RESUME',
        payload: { taskId, tabId: tab?.id },
      });

      const pausedStatus = await chrome.runtime.sendMessage({
        type: 'GET_AGENT_STATUS',
        payload: { taskId },
      });

      // Resume task via BROWSER_TASK_PAUSE_RESUME
      const resumeRes = await chrome.runtime.sendMessage({
        type: 'BROWSER_TASK_PAUSE_RESUME',
        payload: { taskId, tabId: tab?.id },
      });

      const resumedStatus = await chrome.runtime.sendMessage({
        type: 'GET_AGENT_STATUS',
        payload: { taskId },
      });

      return {
        pauseRes,
        pausedStatus,
        resumeRes,
        resumedStatus,
      };
    });

    expect(result.pausedStatus.ok).toBe(true);
    expect(result.pausedStatus.status).toBe('paused');
    expect(result.resumedStatus.ok).toBe(true);
    expect(result.resumedStatus.status).toBe('running');
  } finally {
    await context.close();
    await server.close();
  }
});
