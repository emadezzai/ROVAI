import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase03-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('content bundle wires selection capture with debounce + USER_SELECTION_CAPTURED emission', async () => {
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

    // Verify the content bundle includes selection wiring.
    const contentBundle = readdirSync(resolve(distDir, 'assets')).find((n) =>
      /^content\.ts-.*\.js$/.test(n),
    );
    expect(contentBundle).toBeDefined();
    const text = readFileSync(resolve(distDir, 'assets', contentBundle!), 'utf8');

    // Selection capture must be installed on entry. Minifier renames function
    // names, so we look for behavioral markers instead.
    // Debounce listener for selectionchange / mouseup / keyup.
    expect(text).toContain('selectionchange');
    expect(text).toContain('mouseup');
    expect(text).toContain('keyup');
    // Emits USER_SELECTION_CAPTURED via sendMessage.
    expect(text).toContain('USER_SELECTION_CAPTURED');
    // getSelectionPayload helper exists — look for the .toString().trim() chain.
    expect(text).toContain('toString().trim()');
    // debug surface
    expect(text).toContain('__rovaiContent');
    // window.getSelection() is called for capture
    expect(text).toContain('getSelection()');
    // Debounce delay constant
    expect(text).toContain('150');
  } finally {
    await context.close();
  }
});
