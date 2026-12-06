import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase03-barrier-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('barrier module is bundled into events.ts chunk with the full event list', async () => {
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

    // The events.ts bundle must include every barrier event literal.
    const eventsBundle = readdirSync(resolve(distDir, 'assets')).find((n) =>
      /^events\.ts-.*\.js$/.test(n),
    );
    expect(eventsBundle).toBeDefined();
    const text = readFileSync(resolve(distDir, 'assets', eventsBundle!), 'utf8');
    for (const ev of ['keydown', 'click', 'mousedown', 'wheel', 'touchstart', 'pointerdown', 'drop', 'compositionstart']) {
      expect(text, `events bundle missing ${ev}`).toContain(`"${ev}"`);
    }
  } finally {
    await context.close();
  }
});
