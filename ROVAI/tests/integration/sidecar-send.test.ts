import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-sidecar-send-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\` before integration tests.`);
}

rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('5.T5: sidecar sends USER_ASK message, renders user bubble, and initiates assistant response', async () => {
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

  const consoleErrors: string[] = [];
  context.on('weberror', (err) => consoleErrors.push(err.error().message));

  try {
    let sw = context.serviceWorkers()[0];
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    }
    expect(sw).toBeTruthy();

    const swUrl = sw.url();
    const extIdMatch = swUrl.match(/chrome-extension:\/\/([a-z]+)\//);
    expect(extIdMatch).toBeTruthy();
    const extId = extIdMatch![1];

    const page = await context.newPage();
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const sidecarUrl = `chrome-extension://${extId}/src/sidecar/index.html`;
    await page.goto(sidecarUrl);

    // Wait for sidecar to mount
    await page.waitForSelector('.sidecar', { timeout: 10_000 });

    // Type prompt into textarea
    const textarea = await page.waitForSelector('.message-textarea');
    await textarea.fill('Hello ROVAI, what is this page about?');

    // Click Send
    const sendButton = await page.waitForSelector('.send-button:not([disabled])');
    await sendButton.click();

    // Verify user bubble appears with the query text
    const userBubble = await page.waitForSelector('.message-bubble.user', { timeout: 5_000 });
    const userText = await userBubble.textContent();
    expect(userText).toContain('Hello ROVAI, what is this page about?');

    // Verify assistant row or streaming indicator appears
    const assistantRow = await page.waitForSelector('.message-row.assistant', { timeout: 5_000 });
    expect(assistantRow).toBeTruthy();

    // Verify textarea cleared after sending
    const currentVal = await textarea.inputValue();
    expect(currentVal).toBe('');

    expect(consoleErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
