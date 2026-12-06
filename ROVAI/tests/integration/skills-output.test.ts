/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-020-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

async function startFixtureServer(): Promise<{ url: string; stop: () => Promise<void> }> {
  const ecomHtml = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/ecommerce.html'), 'utf8');
  const srv = http.createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(ecomHtml);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => new Promise<void>((r) => srv.close(() => r())),
  };
}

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

async function seedOutputSkills(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readwrite');
      const store = tx.objectStore('skills');
      store.put({
        id: 'skill-extract-products',
        slug: 'extract-products',
        name: 'Extract Products',
        description: 'Extract product catalog rows into structured price table.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'tools',
        instructions: 'Extract the products on page and call skill_output.',
        allowedTools: ['browser_read', 'skill_output'],
        output: {
          format: 'table',
          columns: [
            { name: 'name', type: 'text', required: true, description: '' },
            { name: 'price', type: 'number', required: true, description: '' },
            { name: 'category', type: 'enum', required: false, description: '', options: ['Drone', 'Camera'] },
          ],
        },
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        steps: [],
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      store.put({
        id: 'skill-chain-summary',
        slug: 'chain-summary',
        name: 'Chain Summary',
        description: 'Summarize chained product rows.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'Summarize chained product rows payload: {{rows}}',
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        output: { format: 'text', columns: [] },
        steps: [],
        args: [{ name: 'rows', label: 'Rows JSON', required: true }],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      store.put({
        id: 'skill-unmatched',
        slug: 'unmatched-skill',
        name: 'Unmatched Arg Skill',
        description: 'Requires missing ticket argument.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'Ticket {{ticket_id}}',
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        output: { format: 'text', columns: [] },
        steps: [],
        args: [{ name: 'ticket_id', label: 'Ticket ID', required: true }],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

test.describe('020 skill-structured-output E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;
  let fixtureSrv: { url: string; stop: () => Promise<void> } | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    await fixtureSrv?.stop();
    fakeLLM = null;
    fixtureSrv = null;
  });

  test('AC-01, AC-03, AC-04, AC-05, AC-06: table output, CSV download bytes, Send-to-skill chain, and 2x mismatch fallback', async () => {
    const userDataDir = `/tmp/rovai-020-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    fixtureSrv = await startFixtureServer();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);
      const ecomPage = await ext.context.newPage();
      await ecomPage.goto(fixtureSrv.url, { waitUntil: 'domcontentloaded' });

      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });
      await seedOutputSkills(opts);
      await opts.reload({ waitUntil: 'domcontentloaded' });

      // AC-06 Options screenshot
      await opts.getByTestId('skill-row-extract-products').click();
      await opts.getByTestId('skill-output-section').scrollIntoViewIfNeeded();
      await opts.screenshot({ path: resolve(shotBase, 'ac06-output-options.png') });

      const webTabId = await ext.sw.evaluate(async (u: string) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url?.startsWith(u))?.id ?? null;
      }, fixtureSrv.url);

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${webTabId}`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      // 1. AC-01 + AC-04: Valid table with formula-injection + Arabic text
      await input.fill('/extract-products');
      await expect(sidecar.getByRole('option', { name: /extract-products/i })).toBeVisible({ timeout: 5_000 });
      await sidecar.getByRole('option', { name: /extract-products/i }).click();

      fakeLLM.enqueueToolUse(
        'skill_output',
        {
          rows: [
            { name: 'Autonomous Drone Pro X', price: 799, category: 'Drone' },
            { name: '=SUM(1,2) طائرة', price: 299, category: 'Camera' },
          ],
        },
        { whenSystem: 'Extract Products' },
      );
      fakeLLM.enqueueText('Extracted 2 products.', { whenSystem: 'Extract Products' });

      await input.fill('Extract products table');
      await input.press('Enter');

      await expect(sidecar.getByTestId('skill-table')).toBeVisible({ timeout: 15_000 });
      await expect(sidecar.getByTestId('skill-table')).toContainText('Autonomous Drone Pro X');
      await expect(sidecar.getByTestId('skill-table')).toContainText('799');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-table.png') });

      // AC-04 Download CSV and inspect exact bytes
      const downloadPromise = sidecar.waitForEvent('download');
      await sidecar.getByTestId('skill-table-download-csv').click();
      const download = await downloadPromise;
      const dlPath = await download.path();
      const csvBytes = readFileSync(dlPath!, 'utf8');
      expect(csvBytes.startsWith('\uFEFF')).toBe(true);
      expect(csvBytes).toContain('\r\n');
      expect(csvBytes).toContain("'=SUM(1,2) طائرة");

      // AC-05 Chain "Send to skill..." -> unmatched disabled, chain-summary enabled & receives {{rows}}
      await sidecar.getByTestId('skill-table-chain-btn').click();
      await expect(sidecar.getByTestId('skill-chain-target-unmatched-skill')).toBeDisabled();
      await expect(sidecar.getByTestId('skill-chain-target-chain-summary')).toBeEnabled();

      fakeLLM.enqueueText('Chained summary finished.', { whenSystem: 'Chain Summary' });
      await sidecar.getByTestId('skill-chain-target-chain-summary').click();
      await expect(sidecar.locator('body')).toContainText('Chained summary finished.', { timeout: 15_000 });

      const chainReq = fakeLLM
        .requests()
        .find((r) => JSON.stringify(r.body?.system || '').includes('Chain Summary'));
      expect(JSON.stringify(chainReq?.body?.system || '')).toContain('Autonomous Drone Pro X');

      // 2. AC-03: Two invalid payloads trigger 2x is_error repair retries + mismatch fallback banner (no broken table)
      await sidecar.getByRole('button', { name: 'Remove skill' }).click().catch(() => {});
      await input.fill('/extract-products');
      await expect(sidecar.getByRole('option', { name: /extract-products/i })).toBeVisible({ timeout: 5_000 });
      await sidecar.getByRole('option', { name: /extract-products/i }).click();

      fakeLLM.enqueueToolUse(
        'skill_output',
        { rows: [{ name: 'Bad 1', price: 'not-a-number', category: 'Drone' }] },
        { whenSystem: 'Extract Products' },
      );
      fakeLLM.enqueueToolUse(
        'skill_output',
        { rows: [{ name: 'Bad 2', price: 'still-bad', category: 'Drone' }] },
        { whenSystem: 'Extract Products' },
      );
      fakeLLM.enqueueText('Fallback raw price is $799.', { whenSystem: 'Extract Products' });

      await input.fill('Try failing validation');
      await input.press('Enter');

      await expect(sidecar.getByTestId('skill-table-mismatch')).toBeVisible({ timeout: 15_000 });
      await sidecar.getByTestId('skill-table-mismatch').scrollIntoViewIfNeeded();
      await expect(sidecar.locator('body')).toContainText('Fallback raw price is $799.');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac03-mismatch.png') });

      const mismatchReqs = fakeLLM
        .requests()
        .filter((r) => JSON.stringify(r.body?.system || '').includes('Extract Products'));
      const mismatchSerialized = JSON.stringify(mismatchReqs);
      expect(mismatchSerialized).toContain('price: expected number at row 1');
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
