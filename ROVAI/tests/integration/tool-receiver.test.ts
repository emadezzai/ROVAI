import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync, readFileSync, readdirSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase03-tool-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('content script bundle (content.ts-*.js) includes selection + barrier + receiver + serialize', async () => {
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

    // Verify the content script bundle exists and contains all our modules.
    const assetsDir = resolve(distDir, 'assets');
    const contentBundle = readdirSync(assetsDir).find((n) => /^content\.ts-.*\.js$/.test(n));
    const eventsBundle = readdirSync(assetsDir).find((n) => /^events\.ts-.*\.js$/.test(n));
    expect(contentBundle, 'content.ts bundle').toBeDefined();
    expect(eventsBundle, 'events.ts bundle').toBeDefined();

    const contentText = readFileSync(resolve(assetsDir, contentBundle!), 'utf8');
    const eventsText = readFileSync(resolve(assetsDir, eventsBundle!), 'utf8');

    // Content bundle must contain the tool receiver and serialize.
    // Minifier renames functions; we check the dispatch table strings.
    expect(contentText).toContain('GET_CONTENT');
    expect(contentText).toContain('CALL_TOOL');
    expect(contentText).toContain('toolActivated');
    expect(contentText).toContain('SCREENSHOT_REGION');
    // serializePage logic: looks for the typeMap key checks
    expect(contentText).toContain('SCRIPT');
    expect(contentText).toContain('TEXTAREA');
    expect(contentText).toContain('aria-label');

    // Events bundle: barrier module is loaded (minifier renames functions)
    expect(eventsText).toContain('addEventListener');
    expect(eventsText).toContain('stopImmediatePropagation');
    expect(eventsText).toContain('preventDefault');
    // MSG.* enum references
    expect(eventsText).toContain('START_OVERLAY');
    expect(eventsText).toContain('STOP_BLOCKING');

    // Verify the content.css is in the right place for chrome to load.
    expect(existsSync(resolve(distDir, 'src/content/content.css'))).toBe(true);

    // Verify the built manifest references the correct content assets.
    const manifest = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
    const cs = manifest.content_scripts[0];
    expect(cs.js).toEqual(
      expect.arrayContaining([expect.stringMatching(/events\.ts-.*\.js$/)]),
    );
    expect(cs.js).toEqual(
      expect.arrayContaining([expect.stringMatching(/content\.ts-.*\.js$/)]),
    );
  } finally {
    await context.close();
  }
});
