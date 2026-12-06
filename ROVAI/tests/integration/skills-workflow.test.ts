/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-015-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

async function startFixtureServer(): Promise<{ url: string; stop: () => Promise<void> }> {
  const invoicesHtml = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/invoices.html'), 'utf8');
  const formHtml = readFileSync(resolve(repoRoot, 'tests/fixtures/pages/form.html'), 'utf8');
  const srv = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url?.startsWith('/form.html')) {
      res.end(formHtml);
      return;
    }
    res.end(invoicesHtml);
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

async function seedWorkflowSkills(page: Page, baseUrl: string): Promise<void> {
  await page.evaluate(async (fixtureUrl: string) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readwrite');
      const store = tx.objectStore('skills');
      store.put({
        id: 'skill-invoice-wf',
        slug: 'invoice-wf',
        name: 'Invoice Workflow',
        description: 'Open invoices, filter date, extract overdue, draft reminder, approve, and send.',
        icon: 'wrench',
        invocation: 'both',
        kind: 'workflow',
        instructions: '',
        steps: [
          {
            id: 's1',
            type: 'open',
            instruction: `${fixtureUrl}/invoices.html`,
            target: { url: `${fixtureUrl}/invoices.html` },
            onFail: 'stop',
          },
          {
            id: 's2',
            type: 'act',
            instruction: 'Filter invoices by 2026-W47',
            target: { selector: '[data-testid="date-filter"]', label: 'Date filter' },
            onFail: 'stop',
          },
          {
            id: 's3',
            type: 'extract',
            instruction: 'Extract overdue invoice rows from #invoices-table',
            output: 'overdue',
            onFail: 'stop',
          },
          {
            id: 's4',
            type: 'ask',
            instruction: 'Summarize overdue invoice {{overdue}} in one line',
            output: 'summary',
            onFail: 'stop',
          },
          {
            id: 's5',
            type: 'approval',
            instruction: 'Approve sending reminder for {{summary}}',
            onFail: 'stop',
          },
          {
            id: 's6',
            type: 'act',
            instruction: 'Click Send reminder for {{summary}}',
            target: { selector: '[data-testid="send-reminder-101"]', label: 'Send reminder' },
            onFail: 'stop',
          },
        ],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      store.put({
        id: 'skill-drift-wf',
        slug: 'drift-wf',
        name: 'Drift Stop Workflow',
        description: 'Stops with 3 recovery actions when filter element fails.',
        icon: 'wrench',
        invocation: 'both',
        kind: 'workflow',
        instructions: '',
        steps: [
          {
            id: 'd1',
            type: 'open',
            instruction: `${fixtureUrl}/invoices.html`,
            target: { url: `${fixtureUrl}/invoices.html` },
            onFail: 'stop',
          },
          {
            id: 'd2',
            type: 'act',
            instruction: 'Type into removed date filter',
            target: { selector: '#removed-date-filter', label: 'Removed date filter' },
            onFail: 'stop',
          },
        ],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        args: [],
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
  }, baseUrl);
}

test.describe('015 skill-workflow-steps E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;
  let fixtureSrv: { url: string; stop: () => Promise<void> } | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    await fixtureSrv?.stop();
    fakeLLM = null;
    fixtureSrv = null;
  });

  test('AC-01, AC-02, AC-03, AC-04, AC-07: sequential workflow, approval block, drift recovery, stop & privacy recorder', async () => {
    const userDataDir = `/tmp/rovai-015-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    fixtureSrv = await startFixtureServer();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);

      // Open target page first so active tab queries find a non-extension web page
      const webPage = await ext.context.newPage();
      await webPage.goto(`${fixtureSrv.url}/form.html`, { waitUntil: 'domcontentloaded' });

      // 1. Recorder AC-03: inject password field on form.html, record safe + password inputs -> verify zero secret stored
      await webPage.evaluate(() => {
        const pw = document.createElement('input');
        pw.id = 'secret-pass';
        pw.type = 'password';
        pw.name = 'password';
        document.querySelector('#contact-form')?.appendChild(pw);
      });

      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });
      await seedWorkflowSkills(opts, fixtureSrv.url);
      await opts.reload({ waitUntil: 'domcontentloaded' });

      // Screenshot Options Steps builder tab (T-05 live UI)
      await opts.getByTestId('skill-row-invoice-wf').click();
      await opts.getByTestId('skill-steps-section').scrollIntoViewIfNeeded();
      await expect(opts.getByTestId('skill-step-row-0')).toBeVisible();
      await opts.screenshot({ path: resolve(shotBase, 'ac05-steps-tab.png') });

      // Start recorder on webPage tab via real background handler
      const targetTabId = await ext.sw.evaluate(async (formUrl: string) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url?.startsWith(formUrl))?.id ?? null;
      }, fixtureSrv.url);
      expect(targetTabId).toBeTruthy();

      await opts.evaluate(async (tid: number) => {
        await chrome.runtime.sendMessage({ type: 'RECORDER_START', payload: { tabId: tid } });
      }, targetTabId!);

      await webPage.locator('#name').fill('Alice Example');
      await webPage.locator('#name').dispatchEvent('change');
      await webPage.locator('#secret-pass').fill('TOP_SECRET_PW_999');
      await webPage.locator('#secret-pass').dispatchEvent('change');
      await webPage.locator('#submit-btn').click();
      await webPage.waitForTimeout(200);

      const recResult = await opts.evaluate(async (tid: number) => {
        return chrome.runtime.sendMessage({ type: 'RECORDER_STOP', payload: { tabId: tid } }) as Promise<{
          ok?: boolean;
          steps?: Array<{ type: string; instruction: string }>;
        }>;
      }, targetTabId!);
      expect(recResult.ok).toBe(true);
      const serializedDraft = JSON.stringify(recResult.steps || []);
      expect(serializedDraft).toContain('Alice Example');
      expect(serializedDraft).not.toContain('TOP_SECRET_PW_999');
      expect(recResult.steps?.some((s) => s.type === 'approval')).toBe(true);
      await webPage.screenshot({ path: resolve(shotBase, 'ac03-recorder-privacy.png') });

      // 2. Open Sidecar for AC-01 & AC-02 (6-step Invoice Workflow)
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${targetTabId}`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      fakeLLM.enqueueToolUse('task_complete', { summary: 'Filtered date to 2026-W47' }, { whenSystem: 'executing one step' });
      fakeLLM.enqueueToolUse('task_complete', { summary: '["INV-101 ($420)"]' }, { whenSystem: 'executing one step' });
      fakeLLM.enqueueText('1 overdue invoice: INV-101 ($420)', { whenSystem: 'Summarize overdue invoice' });
      fakeLLM.enqueueToolUse('task_complete', { summary: 'Sent reminder for INV-101' }, { whenSystem: 'executing one step' });

      await input.fill('/invoice-wf');
      await expect(sidecar.getByRole('option', { name: /invoice-wf/i })).toBeVisible({ timeout: 5_000 });
      await sidecar.getByRole('option', { name: /invoice-wf/i }).click();
      await input.fill('Run invoice reminders');
      await input.press('Enter');

      // Blocks at Step 5 approval card! Steps 1-4 completed, Step 6 hasn't run yet.
      await expect(sidecar.getByTestId('skill-approval-card')).toBeVisible({ timeout: 20_000 });
      await expect(sidecar.getByTestId('skill-run-view')).toBeVisible();
      await expect(sidecar.getByTestId('skill-run-step-3')).toContainText('✓');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac02-approval.png') });

      await sidecar.getByTestId('skill-approval-approve').click();
      await expect(sidecar.getByTestId('skill-run-status')).toContainText('done', { timeout: 15_000 });
      await expect(sidecar.getByTestId('skill-run-step-5')).toContainText('✓');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-run-order.png') });

      // 3. AC-04: Drift recovery banner on removed date filter
      await sidecar.getByRole('button', { name: 'Remove skill' }).click();
      await input.fill('/drift-wf');
      await expect(sidecar.getByText('Drift Stop Workflow')).toBeVisible({ timeout: 5_000 });
      await sidecar.getByText('Drift Stop Workflow').first().click();

      fakeLLM.enqueueError(
        400,
        'invalid_request_error',
        'Target #removed-date-filter not found',
        { whenSystem: 'Drift Stop Workflow' },
      );
      await input.fill('Run drift test');
      await input.press('Enter');

      await expect(sidecar.getByTestId('skill-run-failure')).toBeVisible({ timeout: 15_000 });
      await expect(sidecar.getByTestId('skill-run-find-agent')).toBeVisible();
      await expect(sidecar.getByTestId('skill-run-show-me')).toBeVisible();
      await expect(sidecar.getByTestId('skill-run-retry')).toBeVisible();
      await sidecar.screenshot({ path: resolve(shotBase, 'ac04-drift.png') });

      // 4. AC-07: Stop mid-run while blocked on approval -> final state stopped persisted
      await sidecar.getByRole('button', { name: 'Remove skill' }).click();
      await input.fill('/invoice-wf');
      await expect(sidecar.getByRole('option', { name: /invoice-wf/i })).toBeVisible({ timeout: 5_000 });
      await sidecar.getByRole('option', { name: /invoice-wf/i }).click();

      fakeLLM.enqueueToolUse('task_complete', { summary: 'Filtered' }, { whenSystem: 'executing one step' });
      fakeLLM.enqueueToolUse('task_complete', { summary: '["INV-101"]' }, { whenSystem: 'executing one step' });
      fakeLLM.enqueueText('Summary', { whenSystem: 'Summarize overdue invoice' });

      await input.fill('Run and stop mid-way');
      await input.press('Enter');

      await expect(sidecar.getByTestId('skill-approval-card')).toBeVisible({ timeout: 20_000 });
      await sidecar.getByTestId('skill-run-stop').click();
      await expect(sidecar.getByTestId('skill-run-status')).toContainText('stopped', { timeout: 10_000 });
      await expect(sidecar.locator('body')).toContainText('stopped by user', { timeout: 10_000 });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac07-stopped.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
