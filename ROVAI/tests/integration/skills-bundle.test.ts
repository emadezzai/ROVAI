/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-019-shots';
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

async function putBundleInIDB(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills', 'skillFiles'], 'readwrite');
      tx.objectStore('skills').put({
        id: 'skill-brand-bundle',
        slug: 'brand-copy-review',
        name: 'Brand Copy Review',
        description: 'Audits marketing copy against the bundled banned-terms reference CSV file.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'Read `references/banned-terms.csv` and `references/missing-guide.md` before grading copy.',
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: true, ntp: false },
        files: [{ path: 'references/banned-terms.csv', size: 23, mime: 'text/csv' }],
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      tx.objectStore('skillFiles').put({
        id: 'skill-brand-bundle:references/banned-terms.csv',
        skillId: 'skill-brand-bundle',
        path: 'references/banned-terms.csv',
        mime: 'text/csv',
        size: 23,
        content: 'synergy,disrupt,cheaply',
        isImage: false,
        updatedAt: 1000,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

test.describe('019 skill-bundles E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    fakeLLM = null;
  });

  test('AC-01, AC-02, AC-04: broken ref banner in Options, scoped read_skill_file rejected without skill, allowed after use_skill', async () => {
    const userDataDir = `/tmp/rovai-019-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);

      // 1. Options -> seed bundle + inspect broken-ref banner on live UI (AC-04)
      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });
      await putBundleInIDB(opts);
      await opts.reload({ waitUntil: 'domcontentloaded' });
      await opts.getByTestId('skill-row-brand-copy-review').click();
      await expect(opts.getByTestId('skill-broken-refs')).toContainText('references/missing-guide.md');
      await opts.screenshot({ path: resolve(shotBase, 'ac04-broken-ref.png') });

      // Switch to Files tab and verify CSV file displays in tree & editor
      await opts.getByTestId('skill-tab-files').click();
      await expect(opts.getByTestId('skill-files-list')).toContainText('references/banned-terms.csv');

      // 2. Sidecar: Step 1 -> model tries read_skill_file without active skill (AC-02) -> rejected
      // Then calls use_skill -> read_skill_file succeeds and receives CSV contents (AC-01)
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      fakeLLM.enqueueToolUse('read_skill_file', { path: 'references/banned-terms.csv' }, { whenSystem: 'brand-copy-review' });
      fakeLLM.enqueueToolUse('use_skill', { slug: 'brand-copy-review', reason: 'audit copy' }, { whenSystem: 'brand-copy-review' });
      fakeLLM.enqueueToolUse('read_skill_file', { path: 'references/banned-terms.csv' }, { whenSystem: 'brand-copy-review' });
      fakeLLM.enqueueText('Flagged banned terms found in CSV: synergy, disrupt, cheaply.', { whenSystem: 'brand-copy-review' });

      await input.fill('Review our headline: Synergy that disrupts cheaply.');
      await input.press('Enter');

      await expect(sidecar.locator('body')).toContainText('Flagged banned terms found in CSV: synergy, disrupt, cheaply.', {
        timeout: 15_000,
      });

      const reqs = fakeLLM.requests();
      const stepReqs = reqs.filter((r) => JSON.stringify(r.body?.system || '').includes('brand-copy-review'));
      // Verify Step 1 tools did NOT contain read_skill_file, Step 3 (after use_skill) DID contain read_skill_file,
      // and Step 4 saw the CSV content in tool_result!
      const step1Tools = ((stepReqs[0]?.body?.tools as Array<{ name: string }>) || []).map((t) => t.name);
      expect(step1Tools).not.toContain('read_skill_file');
      const allSerialized = JSON.stringify(stepReqs);
      expect(allSerialized).toContain('is not permitted');
      expect(allSerialized).toContain('synergy,disrupt,cheaply');

      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-read-file.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
