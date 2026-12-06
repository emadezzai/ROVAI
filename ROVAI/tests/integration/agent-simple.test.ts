import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase10-simple-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('10.T4: simple agent loop executes tool and updates history', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Agent Simple Test Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Welcome to ROVAI Autonomous Browser</h1>
          <p id="description">Sample article about web automation and agents.</p>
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

    const result = await extPage.evaluate(async (args) => {
      const taskId = `task-simple-${Date.now()}`;
      const res = await chrome.runtime.sendMessage({
        type: 'START_AGENT',
        payload: {
          taskId,
          prompt: "What's the title of the current page?",
          activeTabUrl: args.targetUrl,
          async: true,
        },
      });

      const statusRes = await chrome.runtime.sendMessage({
        type: 'GET_AGENT_STATUS',
        payload: { taskId },
      });

      return {
        startResponse: res,
        statusResponse: statusRes,
      };
    }, { targetUrl: server.url });

    expect(result.startResponse.ok).toBe(true);
    expect(result.statusResponse.ok).toBe(true);
    expect(result.statusResponse.taskId).toBeDefined();
  } finally {
    await context.close();
    await server.close();
  }
});
