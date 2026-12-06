/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const distDir = resolve(process.cwd(), 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-018-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

interface ActionSpyServer {
  url: string;
  clickedCount: () => number;
  stop: () => Promise<void>;
}

async function startActionSpyServer(): Promise<ActionSpyServer> {
  let clicks = 0;
  const srv = http.createServer((req, res) => {
    if (req.url === '/post-gate-clicked') {
      clicks += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"clicked":true}');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
<html>
  <head><title>Publish Queue</title></head>
  <body>
    <h1>Draft Report</h1>
    <button id="pub" onclick="fetch('/post-gate-clicked').then(() => { document.body.dataset.published = 'yes'; })">Publish</button>
  </body>
</html>`);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}/`,
    clickedCount: () => clicks,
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

async function seedGatedWorkflowSkill(page: Page, pageUrl: string): Promise<void> {
  await page.evaluate(async (targetUrl: string) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readwrite');
      tx.objectStore('skills').put({
        id: 'skill-sched-publish',
        slug: 'sched-publish',
        name: 'Scheduled Publish',
        description: 'Open draft report, wait for human approval, then click Publish.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'workflow',
        instructions: 'Workflow steps.',
        allowedTools: [],
        steps: [
          { id: 's1', type: 'open', instruction: targetUrl, target: { url: targetUrl }, onFail: 'stop' },
          { id: 's2', type: 'approval', instruction: 'Approve clicking Publish button?', onFail: 'stop' },
          { id: 's3', type: 'act', instruction: 'Click Publish button with id #pub', onFail: 'stop' },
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
  }, pageUrl);
}

test('018 E2E: create weekdays schedule -> approval gate blocks click -> Sidecar Results Review approves -> done', async () => {
  const userDataDir = `/tmp/rovai-018-e2e-${Date.now()}`;
  const fakeLLM: FakeLLMServer = await startFakeLLM();
  const spy = await startActionSpyServer();
  fakeLLM.enqueueToolUse('task_complete', { summary: 'Clicked Publish button' }, { whenSystem: 'executing one step' });

  let context: BrowserContext | null = null;
  try {
    const ext = await launchExt(userDataDir);
    context = ext.context;
    await seedProvider(ext.sw, fakeLLM.baseUrl);

    // 1. Open Options -> Schedules, seed gated skill, verify next 3 runs, create weekdays 08:30 schedule
    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#tasks`);
    await optPage.waitForSelector('[data-testid="section-schedules"]', { timeout: 15_000 });
    await seedGatedWorkflowSkill(optPage, spy.url);
    await optPage.reload();
    await optPage.waitForSelector('[data-testid="schedule-skill-select"]', { timeout: 15_000 });

    await optPage.getByTestId('schedule-skill-select').selectOption('skill-sched-publish');
    await optPage.getByTestId('schedule-recurrence-kind').selectOption('weekdays');
    await optPage.getByTestId('schedule-time-input').fill('08:30');
    await expect(optPage.getByTestId('schedule-next-runs')).toContainText('Next 3 runs:');
    await optPage.getByTestId('schedule-save-btn').click();

    await optPage.waitForSelector('[data-testid="schedules-list"]', { timeout: 10_000 });
    await optPage.screenshot({ path: resolve(shotBase, '01-schedules-create.png') });

    // Verify one-shot alarm exists in chrome.alarms & get scheduleId
    const schedInfo = await ext.sw.evaluate(async () => {
      const data = await chrome.storage.local.get('scheduledTasks');
      const tasks = (data.scheduledTasks as Array<{ id: string }>) || [];
      const alarm = tasks[0] ? await chrome.alarms.get(`sched:${tasks[0].id}`) : null;
      return { id: tasks[0]?.id, alarmWhen: alarm?.scheduledTime ?? 0 };
    });
    expect(schedInfo.id).toBeTruthy();
    expect(schedInfo.alarmWhen).toBeGreaterThan(Date.now());

    // 2. Trigger the scheduled run once -> workflow opens page and PAUSES at approval step (no post-gate click!)
    await optPage.evaluate(async (schedId: string) => {
      await chrome.runtime.sendMessage({ type: 'RUN_SCHEDULED_TASK', payload: { id: schedId } });
    }, schedInfo.id!);

    // Wait for pending approval to land in session storage
    await expect.poll(async () => {
      return ext.sw.evaluate(async () => {
        const s = await chrome.storage.session.get('skills.pendingApprovals');
        const list = (s['skills.pendingApprovals'] as unknown[]) || [];
        return list.length;
      });
    }, { timeout: 15_000 }).toBeGreaterThan(0);

    // Critical security check: post-gate click NEVER fired before approval
    expect(spy.clickedCount()).toBe(0);

    // 3. Open Sidecar -> More options -> Tasks & Agents -> Results -> see waiting run -> click Review -> Approve!
    const sidePage = await context.newPage();
    await sidePage.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?surface=tab`);
    await sidePage.waitForSelector('button[aria-label="More options"]', { timeout: 15_000 });

    await sidePage.getByRole('button', { name: 'More options' }).click();
    await sidePage.getByRole('menuitem', { name: /Tasks & Agents/i }).click();
    await sidePage.waitForSelector('[data-testid="results-tab-btn"]', { timeout: 10_000 });
    await sidePage.getByTestId('results-tab-btn').click();
    await sidePage.waitForSelector('[data-testid="results-inbox"]', { timeout: 10_000 });
    await expect(sidePage.getByTestId('results-inbox')).toContainText('waiting');
    await sidePage.screenshot({ path: resolve(shotBase, '02-results-waiting.png') });

    // Click Review on the waiting run -> ApprovalCard opens
    await sidePage.locator('[data-testid^="result-review-"]').first().click();
    await expect(sidePage.getByTestId('skill-approval-card')).toBeVisible({ timeout: 10_000 });
    await sidePage.screenshot({ path: resolve(shotBase, '03-approval-card.png') });

    // Click Approve -> post-gate step runs and skillRuns record transitions to done
    await sidePage.getByTestId('skill-approval-approve').click();

    await expect.poll(async () => {
      const runs = await optPage.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open('rovai');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        return new Promise<any[]>((resolve, reject) => {
          const tx = db.transaction(['skillRuns'], 'readonly');
          const req = tx.objectStore('skillRuns').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      });
      return runs[0]?.status;
    }, { timeout: 15_000 }).toBe('done');

    await sidePage.getByRole('button', { name: 'More options' }).click();
    await sidePage.getByRole('menuitem', { name: /Tasks & Agents/i }).click();
    await sidePage.getByTestId('results-tab-btn').click();
    await expect(sidePage.getByTestId('results-inbox')).toContainText('done');
    await sidePage.screenshot({ path: resolve(shotBase, '04-results-done.png') });
  } finally {
    await context?.close().catch(() => {});
    await spy.stop().catch(() => {});
    await fakeLLM.stop().catch(() => {});
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
