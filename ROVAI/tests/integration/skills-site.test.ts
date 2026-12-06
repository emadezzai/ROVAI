/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-016-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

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
  return { context, sw, extensionId: sw.url().split('/')[2] };
}

async function seedProvider(sw: Worker, baseUrl: string): Promise<void> {
  await setExtensionStorage(sw, 'local', {
    'providers.v1': {
      entries: [
        {
          id: 'minimax',
          provider: 'minimax',
          settings: { baseURL: `${baseUrl}/v1` },
          auth: 'apiKey',
          status: 'ready',
        },
      ],
      slots: {
        chat: { entryId: 'minimax', modelId: 'MiniMax-M3' },
        agent: { entryId: 'minimax', modelId: 'MiniMax-M3' },
        fast: { entryId: 'minimax', modelId: 'MiniMax-M3' },
      },
    },
    'providers.v1.secrets': { minimax: { apiKey: 'sk-test-1234567890' } },
    'providers.migrated': 1,
  });
}

async function startFixtureSite(): Promise<{ server: Server; port: number }> {
  const server = createServer((req, res) => {
    const url = req.url || '/';
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(`<!doctype html>
<html>
  <head><title>${url.includes('/browse/') ? 'PLAT-1182 Fix login flow' : 'Other Host Page'}</title></head>
  <body>
    <main>
      <h1>${url.includes('/browse/') ? 'Issue PLAT-1182' : 'Other Host'}</h1>
      <p>Sample local test page for ${url}</p>
    </main>
  </body>
</html>`);
  });
  await new Promise<void>((resolveListen) => {
    server.listen(0, '0.0.0.0', () => resolveListen());
  });
  const addr = server.address() as { port: number };
  return { server, port: addr.port };
}

async function dumpSkillsIDB(page: Page): Promise<Array<Record<string, unknown>>> {
  return await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const tx = db.transaction('skills', 'readonly');
      const req = tx.objectStore('skills').getAll();
      req.onsuccess = () => resolve((req.result as Array<Record<string, unknown>>) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  });
}

test.describe('016 site-scoped-skills E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;
  let fixture: { server: Server; port: number } | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    fakeLLM = null;
    if (fixture) {
      await new Promise<void>((resolveClose) => fixture!.server.close(() => resolveClose()));
      fixture = null;
    }
  });

  test('AC-01..AC-05: configure site pattern + live tester, suggest on matching tab, launch via Alt+1, hide siteOnly off-site, mute origin', async () => {
    const userDataDir = `/tmp/rovai-016-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    fixture = await startFixtureSite();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);

      // 1. Options -> Skills: create site-scoped skill + verify invalid pattern validation leaves IDB unchanged
      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });
      await opts.getByTestId('skills-new-btn').click();

      await opts.getByTestId('skill-slug-input').fill('triage-local');
      await opts.getByTestId('skill-name-input').fill('Triage Local');
      await opts
        .getByTestId('skill-desc-input')
        .fill('Inspects local issue pages and drafts severity triage notes.');
      await opts
        .getByTestId('skill-instructions-input')
        .fill('LOCAL_TRIAGE_RULE: Classify severity and summarize steps.');

      await opts.getByTestId('skill-scope-sites').click();
      const patternInput = opts.getByTestId('skill-site-pattern-input');

      // AC-05: Invalid pattern shows inline error and leaves IDB unchanged
      const beforeRows = await dumpSkillsIDB(opts);
      await patternInput.fill('not a valid pattern');
      await opts.getByTestId('skill-site-add-btn').click();
      await expect(opts.getByTestId('skill-site-error')).toBeVisible();
      await opts.screenshot({ path: resolve(shotBase, 'ac05-invalid-pattern.png') });
      const afterInvalidRows = await dumpSkillsIDB(opts);
      expect(afterInvalidRows.some((r) => r['slug'] === 'triage-local')).toBe(false);
      expect(afterInvalidRows.length).toBe(beforeRows.length);

      // Add include + exclude patterns and verify live URL tester
      await patternInput.fill('http://127.0.0.1/browse/*');
      await opts.getByTestId('skill-site-add-btn').click();
      await opts.getByTestId('skill-site-pattern-kind').selectOption('exclude');
      await patternInput.fill('http://127.0.0.1/browse/secret/*');
      await opts.getByTestId('skill-site-add-btn').click();

      await opts.getByTestId('skill-site-test-input').fill(`http://127.0.0.1:${fixture.port}/browse/PLAT-1182`);
      await expect(opts.getByTestId('skill-site-test-result')).toHaveText('Matches');
      await opts.getByTestId('skill-site-test-input').fill(`http://127.0.0.1:${fixture.port}/browse/secret/x`);
      await expect(opts.getByTestId('skill-site-test-result')).toHaveText('Does not match');

      await opts.getByTestId('skill-site-only').check();
      await opts.getByTestId('skill-save-btn').click();
      await expect(opts.locator('.skills-save-status')).toContainText('Saved');
      await opts.screenshot({ path: resolve(shotBase, 'ac05-options-sites.png') });

      // 2. Open matching target tab (127.0.0.1/browse/PLAT-1182)
      const siteTab = await ext.context.newPage();
      await siteTab.goto(`http://127.0.0.1:${fixture.port}/browse/PLAT-1182`, {
        waitUntil: 'domcontentloaded',
      });

      const targetTabId = await ext.sw.evaluate(async (urlPrefix: string) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url?.startsWith(urlPrefix))?.id ?? null;
      }, `http://127.0.0.1:${fixture.port}/browse/`);
      expect(targetTabId).not.toBeNull();

      // Open Sidecar bound to targetTabId -> AC-01 suggestion strip + "This site · 127.0.0.1"
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${targetTabId}`, {
        waitUntil: 'domcontentloaded',
      });
      const strip = sidecar.getByTestId('site-skill-suggestions');
      await expect(strip).toBeVisible({ timeout: 10_000 });
      await expect(strip).toContainText('For 127.0.0.1');
      await expect(strip).toContainText('Triage Local');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-sidecar-suggestions.png') });

      // Slash menu shows "This site · 127.0.0.1" first
      const input = sidecar.locator('.message-textarea');
      await input.fill('/');
      const slashMenu = sidecar.getByTestId('slash-menu');
      await expect(slashMenu).toBeVisible();
      await expect(slashMenu).toContainText('This site');
      await expect(slashMenu).toContainText('127.0.0.1');
      await expect(slashMenu).toContainText('triage-local');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-slash-menu-site.png') });
      await input.press('Escape');

      // Launch suggested skill with Alt+1 -> sends with skill system prompt
      fakeLLM.enqueueText('Severity P1: login validation needs fix.');
      await sidecar.keyboard.press('Alt+Digit1');

      await expect(sidecar.locator('body')).toContainText('Severity P1: login validation needs fix.', {
        timeout: 15_000,
      });
      const reqs = fakeLLM.requests();
      const llmReq = reqs[reqs.length - 1];
      expect(JSON.stringify(llmReq?.body?.system || '')).toContain('LOCAL_TRIAGE_RULE');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-run-result.png') });

      // 3. AC-03: Off-site tab (localhost instead of 127.0.0.1) hides siteOnly skill & suggestion strip
      await siteTab.goto(`http://localhost:${fixture.port}/other`, { waitUntil: 'domcontentloaded' });
      const offside = await ext.context.newPage();
      await offside.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${targetTabId}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(offside.locator('.message-textarea')).toBeVisible({ timeout: 10_000 });
      await expect(offside.getByTestId('site-skill-suggestions')).toHaveCount(0);
      await offside.locator('.message-textarea').fill('/');
      const offSlash = offside.getByTestId('slash-menu');
      await expect(offSlash).toBeVisible();
      await expect(offSlash).not.toContainText('triage-local');
      await offside.screenshot({ path: resolve(shotBase, 'ac03-offsite-hidden.png') });

      // 4. AC-04: Return to 127.0.0.1, click "Don't suggest on this site", verify reload still muted
      await siteTab.goto(`http://127.0.0.1:${fixture.port}/browse/PLAT-200`, {
        waitUntil: 'domcontentloaded',
      });
      await offside.reload({ waitUntil: 'domcontentloaded' });
      await expect(offside.getByTestId('site-skill-suggestions')).toBeVisible({ timeout: 10_000 });
      await offside.getByTestId('site-suggestions-mute').click();
      await expect(offside.getByTestId('site-skill-suggestions')).toHaveCount(0);
      await offside.reload({ waitUntil: 'domcontentloaded' });
      await expect(offside.locator('.message-textarea')).toBeVisible();
      await opts.waitForTimeout(300);
      await expect(offside.getByTestId('site-skill-suggestions')).toHaveCount(0);
      await offside.screenshot({ path: resolve(shotBase, 'ac04-muted-hidden.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
