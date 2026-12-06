import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase10-multistep-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('10.T5: multi-step agent executes multiple tool actions in succession', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Multi Step Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Repositories Overview</h1>
          <a id="trending" href="/trending">Trending Repos</a>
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
      const taskId = `multi-task-${Date.now()}`;
      const [tab] = await chrome.tabs.query({ active: true });

      const step1 = await chrome.runtime.sendMessage({
        type: 'AGENT_EXECUTE_TOOL',
        payload: {
          taskId,
          tabId: tab?.id,
          name: 'browser_get_url_content',
          args: { url: args.targetUrl },
        },
      });

      const step2 = await chrome.runtime.sendMessage({
        type: 'AGENT_EXECUTE_TOOL',
        payload: {
          taskId,
          tabId: tab?.id,
          name: 'search_history',
          args: { query: 'Multi Step' },
        },
      });

      return {
        step1,
        step2,
      };
    }, { targetUrl: server.url });

    expect(result.step1.ok).toBe(true);
    expect(result.step2.ok).toBe(true);
    expect(result.step1.formatted).toContain('Repositories Overview');
  } finally {
    await context.close();
    await server.close();
  }
});
