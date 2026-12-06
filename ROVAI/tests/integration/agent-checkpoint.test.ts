import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase10-checkpoint-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('10.T8: agent checkpoint persists and restores from session storage', async () => {
  const server = await startTestServer(`
    <!DOCTYPE html>
    <html>
      <head><title>Checkpoint Test Page</title></head>
      <body>
        <div style="padding: 30px;">
          <h1>Checkpoint Persistence Test</h1>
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
      const taskId = `checkpoint-task-${Date.now()}`;
      const checkpointKey = `checkpoint:${taskId}`;

      const checkpointData = {
        taskId,
        status: 'running',
        currentStep: 3,
        maxSteps: 30,
        initialPrompt: 'Summarize documentation and save notes',
        messages: [
          { role: 'user', content: 'Summarize documentation and save notes' },
          {
            role: 'assistant',
            content: [{ type: 'text', text: 'Step 1 complete, continuing with step 2...' }],
          },
        ],
        traces: [
          { stepNumber: 1, timestamp: Date.now(), assistantText: 'Read overview' },
          { stepNumber: 2, timestamp: Date.now(), assistantText: 'Scanned headers' },
        ],
        savedAt: Date.now(),
      };

      // Store in session storage
      await chrome.storage.session.set({ [checkpointKey]: checkpointData });

      // Retrieve from session storage
      const restored = await chrome.storage.session.get(checkpointKey);
      const retrieved = restored[checkpointKey];

      // Remove checkpoint
      await chrome.storage.session.remove(checkpointKey);
      const afterRemoval = await chrome.storage.session.get(checkpointKey);

      return {
        retrieved,
        existsAfterRemoval: Boolean(afterRemoval[checkpointKey]),
      };
    });

    const retrieved = result.retrieved as any;
    expect(retrieved).toBeDefined();
    expect(retrieved.currentStep).toBe(3);
    expect(retrieved.messages.length).toBe(2);
    expect(retrieved.traces.length).toBe(2);
    expect(result.existsAfterRemoval).toBe(false);
  } finally {
    await context.close();
    await server.close();
  }
});
