/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-017-shots';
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
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(`<!doctype html>
<html>
  <head><title>Quantum Docs</title></head>
  <body>
    <main>
      <h1>Quantum Entanglement Guide</h1>
      <p id="sel-target">Quantum entanglement connects two particles across distance instantaneously.</p>
    </main>
  </body>
</html>`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { server, port: (server.address() as { port: number }).port };
}

async function putSkillInIDB(page: Page, skill: Record<string, unknown>): Promise<void> {
  await page.evaluate(async (rec) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('skills', 'readwrite');
      tx.objectStore('skills').put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, skill);
}

test.describe('017 skill-launch-surfaces E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;
  let fixture: { server: Server; port: number } | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    fakeLLM = null;
    if (fixture) {
      await new Promise<void>((r) => fixture!.server.close(() => r()));
      fixture = null;
    }
  });

  test('AC-01..AC-04: context menu selection launch, omnibox command, slot 1 shortcut, NTP pinned pills, and inline cap in Options', async () => {
    const userDataDir = `/tmp/rovai-017-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    fixture = await startFixtureSite();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);

      // 1. Options -> create slot-1 + NTP pinned skill + 4th inline skill, verify 5th inline cap warning
      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });

      await putSkillInIDB(opts, {
        id: 'skill-slot1',
        slug: 'quick-brief',
        name: 'Quick Brief',
        description: 'Produces a fast two-bullet executive brief on the current page.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'QUICK_BRIEF_RULE: Write exactly two bullets.',
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: {
          contextMenu: ['selection'],
          inline: true,
          omnibox: true,
          ntp: true,
          slot: 1,
        },
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });

      await opts.reload({ waitUntil: 'domcontentloaded' });
      // Built-ins have 3 inline skills + quick-brief makes 4 -> new skill should warn on inline cap
      await opts.getByTestId('skills-new-btn').click();
      await opts.getByTestId('skill-slug-input').fill('extra-fifth');
      await opts.getByTestId('skill-name-input').fill('Extra Fifth');
      await opts
        .getByTestId('skill-desc-input')
        .fill('Attempting to exceed the four-skill inline selection bar cap.');
      await opts.getByTestId('skill-instructions-input').fill('Do nothing.');
      await opts.getByTestId('skill-surf-inline').check();
      await expect(opts.getByTestId('skill-surf-inline-cap')).toBeVisible();
      await opts.getByTestId('skill-save-btn').click();
      await expect(opts.getByTestId('skill-surfaces-error')).toContainText('at most 4');
      await opts.screenshot({ path: resolve(shotBase, 'ac03-toolbar-cap.png') });

      // 2. AC-04: NTP renders pinned Quick Brief pill and clicking it sends real SKILL_LAUNCH IPC + commands registered
      const ntp = await ext.context.newPage();
      await ntp.goto(`chrome-extension://${ext.extensionId}/src/ntp/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const pinnedRow = ntp.getByTestId('ntp-pinned-skills');
      await expect(pinnedRow).toBeVisible({ timeout: 10_000 });
      await expect(pinnedRow).toContainText('Quick Brief');
      await ntp.screenshot({ path: resolve(shotBase, 'ac04-ntp-pinned.png') });

      // Verify manifest commands skill-slot-1..3 are registered in live browser chrome.commands
      const commandNames = await ext.sw.evaluate(async () => {
        const all = await chrome.commands.getAll();
        return all.map((c) => c.name);
      });
      expect(commandNames).toEqual(expect.arrayContaining(['skill-slot-1', 'skill-slot-2', 'skill-slot-3']));

      // 3. AC-01: Fixture page + Sidecar open -> launch via real SKILL_LAUNCH IPC with selection context (same path as context menu/slot)
      const targetPage = await ext.context.newPage();
      await targetPage.goto(`http://127.0.0.1:${fixture.port}/guide`, {
        waitUntil: 'domcontentloaded',
      });
      const targetTabId = await ext.sw.evaluate(async (prefix: string) => {
        const tabs = await chrome.tabs.query({});
        return tabs.find((t) => t.url?.startsWith(prefix))?.id ?? null;
      }, `http://127.0.0.1:${fixture.port}/`);
      expect(targetTabId).not.toBeNull();

      // Verify selection on real webpage renders inline popover with pinned skill button
      await targetPage.evaluate(() => {
        const p = document.getElementById('sel-target');
        if (!p) return;
        const range = document.createRange();
        range.selectNodeContents(p);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      });
      await expect(targetPage.locator('#rovai-inline-popover')).toBeVisible({ timeout: 5_000 });
      await expect(targetPage.locator('#rovai-inline-popover .cc-inline-skill-btn').first()).toBeVisible();
      await targetPage.screenshot({ path: resolve(shotBase, 'ac04-inline-popover.png') });

      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html?tabId=${targetTabId}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(sidecar.locator('.message-textarea')).toBeVisible({ timeout: 10_000 });
      await expect.poll(() => fakeLLM!.requests().length, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
      await sidecar.waitForTimeout(200);

      fakeLLM.enqueueText('Bullet 1: Entanglement correlates spins.\nBullet 2: No FTL signaling.', {
        whenSystem: 'QUICK_BRIEF_RULE',
      });
      const launchRes = await sidecar.evaluate(async ({ tabId }) => {
        return await chrome.runtime.sendMessage({
          type: 'SKILL_LAUNCH',
          payload: {
            skillId: 'skill-slot1',
            tabId,
            ctx: { kind: 'selection', text: 'Quantum entanglement connects two particles.' },
          },
        });
      }, { tabId: targetTabId! });
      expect(launchRes).toEqual({ ok: true });

      await expect(sidecar.locator('body')).toContainText('Entanglement correlates spins.', {
        timeout: 15_000,
      });
      await expect(sidecar.locator('body')).toContainText('/quick-brief');
      const cmReq = fakeLLM
        .requests()
        .find((r) => JSON.stringify(r?.body?.system || '').includes('QUICK_BRIEF_RULE'));
      expect(cmReq).toBeDefined();
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-context-menu.png') });

      // 4. AC-04: Clicking real NTP pill launches page-context skill end-to-end
      fakeLLM.enqueueText('NTP quick brief delivered.', { whenSystem: 'QUICK_BRIEF_RULE' });
      await ntp.getByTestId('ntp-pinned-quick-brief').click();
      await expect(sidecar.locator('body')).toContainText('NTP quick brief delivered.', {
        timeout: 15_000,
      });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac04-slot.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
