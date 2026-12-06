/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const distDir = resolve(process.cwd(), 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-023-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

async function startFixtureServer(): Promise<{ url: string; stop: () => Promise<void> }> {
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><title>History Fixture</title></head><body><h1>Fixture Page</h1></body></html>');
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}/`,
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

async function seedHistorySkills(page: Page, fixtureUrl: string): Promise<void> {
  await page.evaluate(async (url: string) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readwrite');
      const store = tx.objectStore('skills');
      store.put({
        id: 'skill-hist-demo',
        slug: 'hist-demo',
        name: 'History Demo',
        description: 'Summarizes the active fixture page accurately for run history verification.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'Always start summary with DEMO_V1.',
        allowedTools: [],
        steps: [],
        args: [],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        output: { format: 'text', columns: [] },
        reviewedCapabilities: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      store.put({
        id: 'skill-hist-drift',
        slug: 'hist-drift',
        name: 'History Drift Fail',
        description: 'Failing workflow fixture for inspecting step failure detail in Runs tab.',
        icon: 'wrench',
        invocation: 'both',
        kind: 'workflow',
        instructions: '',
        allowedTools: [],
        steps: [
          { id: 'd1', type: 'open', instruction: url, target: { url }, onFail: 'stop' },
          { id: 'd2', type: 'act', instruction: 'Click #missing-el', target: { selector: '#missing-el' }, onFail: 'stop' },
        ],
        args: [],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: { mcp: [] },
        output: { format: 'text', columns: [] },
        reviewedCapabilities: [],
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
  }, fixtureUrl);
}

test('023 E2E: slash/agent/schedule runs, error detail, versions diff & restore, privacy off', async () => {
  test.setTimeout(120_000);
  const userDataDir = `/tmp/rovai-023-e2e-${Date.now()}`;
  const fakeLLM: FakeLLMServer = await startFakeLLM();
  const fixtureSrv = await startFixtureServer();

  let context: BrowserContext | null = null;
  try {
    const ext = await launchExt(userDataDir);
    context = ext.context;
    await seedProvider(ext.sw, fakeLLM.baseUrl);

    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`);
    await optPage.waitForSelector('[data-testid="skills-new-btn"]', { timeout: 15_000 });
    await seedHistorySkills(optPage, fixtureSrv.url);
    await optPage.reload();

    // Open target web tab + sidecar bound to it
    const webPage = await context.newPage();
    await webPage.goto(fixtureSrv.url, { waitUntil: 'domcontentloaded' });
    const webTabId = await ext.sw.evaluate(async (u: string) => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((t) => t.url?.startsWith(u))?.id ?? null;
    }, fixtureSrv.url);

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${webTabId}`);
    const input = sidecar.locator('.message-textarea');
    await expect(input).toBeVisible({ timeout: 10_000 });

    // 1. Slash run
    fakeLLM.enqueueText('DEMO_V1 slash summary complete.', { whenSystem: 'DEMO_V1' });
    await input.fill('/hist-demo');
    await expect(sidecar.getByRole('option', { name: /hist-demo/i })).toBeVisible({ timeout: 5_000 });
    await sidecar.getByRole('option', { name: /hist-demo/i }).click();
    await input.fill('Summarize page');
    await input.press('Enter');
    await expect(sidecar.locator('.message-list')).toContainText('DEMO_V1 slash summary', { timeout: 15_000 });

    // 2. Agent auto-pick run
    await sidecar.getByRole('button', { name: 'Remove skill' }).click();
    fakeLLM.enqueueToolUse('use_skill', { slug: 'hist-demo', reason: 'summary requested' }, { whenSystem: 'hist-demo' });
    fakeLLM.enqueueText('DEMO_V1 agent picked summary complete.', { whenSystem: 'ROVAI' });
    await input.fill('Summarize with appropriate skill');
    await input.press('Enter');
    await expect(sidecar.locator('.message-list')).toContainText('DEMO_V1 agent picked', { timeout: 15_000 });

    // 3. Scheduled run via RUN_SCHEDULED_TASK
    fakeLLM.enqueueText('DEMO_V1 scheduled summary.', { whenSystem: 'DEMO_V1' });
    await optPage.evaluate(async () => {
      const created = (await chrome.runtime.sendMessage({
        type: 'SCHEDULE_TASK',
        payload: {
          skillId: 'skill-hist-demo',
          skillSlug: 'hist-demo',
          name: 'History Demo Sched',
          prompt: 'Run /hist-demo',
          recurrence: { kind: 'daily', at: '09:00' },
          tz: 'UTC',
        },
      })) as { id: string };
      await chrome.runtime.sendMessage({ type: 'RUN_SCHEDULED_TASK', payload: { id: created.id } });
    });

    await expect.poll(async () => {
      return optPage.evaluate(async () => {
        const res = (await chrome.runtime.sendMessage({
          type: 'RUNS_LIST',
          payload: { skillId: 'skill-hist-demo' },
        })) as { runs?: Array<{ status: string; trigger: string }> };
        return res.runs?.filter((r) => r.status === 'done').map((r) => r.trigger).sort();
      });
    }, { timeout: 15_000 }).toEqual(['agent', 'schedule', 'slash']);

    // 4. Failing drift workflow run (AC-02)
    fakeLLM.enqueueError(400, 'invalid_request_error', 'Element #missing-el not found', { whenSystem: 'History Drift Fail' });
    await input.fill('/hist-drift');
    await expect(sidecar.getByRole('option', { name: /hist-drift/i })).toBeVisible({ timeout: 5_000 });
    await sidecar.getByRole('option', { name: /hist-drift/i }).click();
    await input.fill('Run failing drift');
    await input.press('Enter');
    await expect(sidecar.getByTestId('skill-run-failure')).toBeVisible({ timeout: 15_000 });

    // 5. Inspect Runs tab for hist-demo & hist-drift (AC-01 & AC-02)
    await optPage.reload();
    await optPage.getByTestId('skill-row-hist-demo').click();
    await optPage.getByTestId('skill-tab-runs').click();
    await optPage.waitForSelector('[data-testid="skill-runs-table"]', { timeout: 10_000 });
    await expect(optPage.getByTestId('skill-runs-stats')).toContainText('100.0%');
    await optPage.screenshot({ path: resolve(shotBase, '01-runs-tab.png') });

    await optPage.getByTestId('skill-row-hist-drift').click();
    await optPage.getByTestId('skill-tab-runs').click();
    await optPage.waitForSelector('[data-testid^="skill-run-row-"]', { timeout: 10_000 });
    await optPage.locator('[data-testid^="skill-run-row-"]').first().click();
    await expect(optPage.getByTestId('skill-run-detail-error')).toContainText('#missing-el');
    await optPage.screenshot({ path: resolve(shotBase, '02-run-detail-failed.png') });

    // 6. Edit hist-demo twice -> Versions compare & Restore v1 -> v3 (AC-04 & AC-05)
    await optPage.getByTestId('skill-row-hist-demo').click();
    await optPage.getByTestId('skill-tab-versions').click();
    await optPage.waitForSelector('[data-testid="skill-version-row-1"]', { timeout: 10_000 });
    await optPage.getByTestId('skill-tab-details').click();
    await optPage.getByTestId('skill-instructions-input').fill('Always start summary with DEMO_V2.');
    await optPage.getByTestId('skill-save-btn').click();
    await expect(optPage.locator('.skills-save-status')).toContainText('Saved');

    await optPage.getByTestId('skill-tab-versions').click();
    await optPage.waitForSelector('[data-testid="skill-version-row-2"]', { timeout: 10_000 });
    await expect(optPage.getByTestId('skill-version-compare')).toContainText('DEMO_V2');
    await optPage.screenshot({ path: resolve(shotBase, '03-versions-compare.png') });

    await optPage.getByTestId('skill-version-restore-1').click();
    await optPage.waitForSelector('[data-testid="skill-version-row-3"]', { timeout: 10_000 });
    await expect(optPage.getByTestId('skill-version-row-3')).toContainText('restore');
    await optPage.screenshot({ path: resolve(shotBase, '04-versions-restored.png') });

    // 7. AC-06: Turn runHistory OFF in Privacy -> run hist-demo -> minimal record only
    await optPage.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#privacy`);
    await optPage.locator('label[for="skillRunHistory"]').click();
    await optPage.screenshot({ path: resolve(shotBase, '05-privacy-toggle-off.png') });

    await sidecar.getByRole('button', { name: 'Remove skill' }).click().catch(() => {});
    fakeLLM.enqueueText('Privacy off answer.', { whenSystem: 'DEMO_V1' });
    await input.fill('/hist-demo');
    await expect(sidecar.getByRole('option', { name: /hist-demo/i })).toBeVisible({ timeout: 5_000 });
    await sidecar.getByRole('option', { name: /hist-demo/i }).click();
    await input.fill('Secret input phrase');
    await input.press('Enter');
    await expect(sidecar.locator('.message-list')).toContainText('Privacy off answer', { timeout: 15_000 });

    const newestRun = await optPage.evaluate(async () => {
      const res = (await chrome.runtime.sendMessage({
        type: 'RUNS_LIST',
        payload: { skillId: 'skill-hist-demo', limit: 1 },
      })) as { runs?: Array<Record<string, unknown>> };
      return res.runs?.[0] ?? null;
    });
    expect(newestRun?.status).toBe('done');
    expect(newestRun?.inputs).toBeUndefined();
    expect(newestRun?.outputPreview).toBeUndefined();
    expect(newestRun?.taskIds).toBeUndefined();
  } finally {
    await context?.close().catch(() => {});
    await fixtureSrv.stop().catch(() => {});
    await fakeLLM.stop().catch(() => {});
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
