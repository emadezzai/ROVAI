/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-014-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

const EMOJI_RE = /\p{Extended_Pictographic}/u;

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

async function deleteSkillInIDB(page: Page, id: string): Promise<void> {
  await page.evaluate(async (targetId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('skills', 'readwrite');
      tx.objectStore('skills').delete(targetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, id);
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

test.describe('014 agent-skill-discovery E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    fakeLLM = null;
  });

  test('AC-01, AC-02, AC-03, AC-07: agent picks skill, Change->No skill reruns, user-only excluded, slash icons have no emoji', async () => {
    const userDataDir = `/tmp/rovai-014-main-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(sidecar.locator('.message-textarea')).toBeVisible({ timeout: 10_000 });

      await putSkillInIDB(sidecar, {
        id: 'skill-rel',
        slug: 'release-notes',
        name: 'Release notes',
        description: 'Write changelog release notes from a pull request or commit list. Use when asked for release notes.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'RELEASE_NOTES_RULE: Group by Features and Fixes.',
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });

      await putSkillInIDB(sidecar, {
        id: 'skill-manual',
        slug: 'manual-only',
        name: 'Manual Note',
        description: 'Personal manual formatting template that only the user triggers.',
        icon: 'edit',
        invocation: 'user',
        kind: 'prompt',
        instructions: 'MANUAL_RULE: Wrap in a box.',
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });

      await sidecar.reload({ waitUntil: 'domcontentloaded' });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      // AC-07: Slash menu v2 renders line icons and zero emoji
      await input.fill('/');
      const slashMenu = sidecar.getByTestId('slash-menu');
      await expect(slashMenu).toBeVisible({ timeout: 5_000 });
      const slashText = (await slashMenu.textContent()) || '';
      expect(EMOJI_RE.test(slashText)).toBe(false);
      await sidecar.screenshot({ path: resolve(shotBase, 'ac07-slash-menu.png') });
      await input.fill('/manual');
      await expect(slashMenu).toContainText('manual');
      await input.press('Escape');

      // AC-01 & AC-02: Plain prompt -> catalog excludes manual-only, includes release-notes, attribution appears before final token
      fakeLLM.enqueueToolUse('use_skill', { slug: 'release-notes', reason: 'PR changelog' });
      fakeLLM.enqueueText('v1.0.0 — Features: Skill discovery shipped.', { delayMs: 120 });

      await input.fill('turn this PR into release notes');
      await input.press('Enter');

      const attrib = sidecar.getByTestId('skill-attribution').first();
      await expect(attrib).toBeVisible({ timeout: 15_000 });
      await expect(attrib).toContainText('Using skill');
      await expect(attrib).toContainText('Release notes');
      await expect(sidecar.locator('body')).toContainText('v1.0.0 — Features: Skill discovery shipped.', {
        timeout: 15_000,
      });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-attribution.png') });

      const req0 = fakeLLM.requests()[0];
      expect(JSON.stringify(req0.body.system || '')).toContain('- release-notes:');
      expect(JSON.stringify(req0.body.system || '')).not.toContain('manual-only');
      const req1 = fakeLLM.requests()[1];
      expect(JSON.stringify(req1.body.messages)).toContain('RELEASE_NOTES_RULE');

      // AC-03: Change -> No skill reruns without catalog and collapses first answer
      fakeLLM.enqueueText('Default assistant answer without any skill.');
      await sidecar.getByTestId('skill-change-btn').first().click();
      await expect(sidecar.getByTestId('skill-override-menu')).toBeVisible();
      await sidecar.getByTestId('skill-change-none').click();

      await expect(sidecar.getByTestId('collapsed-answer')).toBeVisible({ timeout: 15_000 });
      await expect(sidecar.locator('body')).toContainText('Default assistant answer without any skill.', {
        timeout: 15_000,
      });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac03-change-rerun.png') });

      const rerunReq = fakeLLM.lastRequest()!;
      expect(JSON.stringify(rerunReq.body.system || '')).not.toContain('<skills>');
      expect(JSON.stringify(rerunReq.body.tools || [])).not.toContain('use_skill');

      // AC-02 part 2: explicit /manual-only still runs
      fakeLLM.enqueueText('Manual skill ran!');
      await input.fill('/');
      await expect(slashMenu).toBeVisible();
      await input.fill('/manual-only');
      await input.press('Enter');
      await input.fill('format this');
      await input.press('Enter');
      await expect(sidecar.locator('body')).toContainText('Manual skill ran!', { timeout: 15_000 });
      expect(JSON.stringify(fakeLLM.lastRequest()?.body.system || '')).toContain('MANUAL_RULE');
      await sidecar.screenshot({ path: resolve(shotBase, 'ac02-manual-skill.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-05: Options validation blocks <40 char agent description with focus and leaves IDB unchanged', async () => {
    const userDataDir = `/tmp/rovai-014-opt-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);
    try {
      const options = await ext.context.newPage();
      await options.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(options.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });

      const beforeRows = await dumpSkillsIDB(options);
      await options.getByTestId('skills-new-btn').click();
      await options.getByTestId('skill-slug-input').fill('short-invalid');
      await options.getByTestId('skill-name-input').fill('Short Invalid');
      await options.getByTestId('skill-desc-input').fill('Too short');
      await options.getByTestId('skill-instructions-input').fill('Some instructions.');
      await options.getByTestId('skill-save-btn').click();

      const err = options.getByTestId('skill-desc-error');
      await expect(err).toBeVisible({ timeout: 5_000 });
      await expect(options.getByTestId('skill-desc-input')).toBeFocused();
      await options.screenshot({ path: resolve(shotBase, 'ac05-validation.png'), fullPage: true });

      const afterRows = await dumpSkillsIDB(options);
      expect(afterRows).toEqual(beforeRows);
      writeFileSync(
        resolve(shotBase, 'ac05-idb-proof.json'),
        JSON.stringify({ before: beforeRows, after: afterRows }, null, 2),
      );
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-06 & AC-08: deleted mid-turn shows warning banner; agent loop path scopes tools & rejects out-of-scope', async () => {
    const userDataDir = `/tmp/rovai-014-edge-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(sidecar.locator('.message-textarea')).toBeVisible({ timeout: 10_000 });

      await putSkillInIDB(sidecar, {
        id: 'skill-ephemeral',
        slug: 'ephemeral-skill',
        name: 'Ephemeral Skill',
        description: 'Temporary skill deleted mid-turn to test graceful fallback.',
        icon: 'doc-text',
        invocation: 'both',
        kind: 'prompt',
        instructions: 'EPHEMERAL_INSTRUCTIONS',
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });

      await putSkillInIDB(sidecar, {
        id: 'skill-scoped',
        slug: 'scoped-reader',
        name: 'Scoped Reader',
        description: 'Read-only scoped skill for agent path verification.',
        icon: 'search',
        invocation: 'both',
        kind: 'tools',
        allowedTools: ['browser_read'],
        instructions: 'Only read the page.',
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });

      // AC-06: delete ephemeral-skill while fakeLLM delays use_skill reply
      fakeLLM.enqueueToolUse('use_skill', { slug: 'ephemeral-skill', reason: 'test removal' }, { delayMs: 200 });
      fakeLLM.enqueueText('Fallback assistant completed the turn.');

      const input = sidecar.locator('.message-textarea');
      await input.fill('run ephemeral skill');
      await input.press('Enter');

      await expect.poll(() => fakeLLM!.requests().length, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
      await deleteSkillInIDB(sidecar, 'skill-ephemeral');

      await expect(sidecar.getByTestId('skill-unavailable-banner')).toBeVisible({ timeout: 15_000 });
      await expect(sidecar.locator('body')).toContainText('Fallback assistant completed the turn.', {
        timeout: 15_000,
      });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac06-removed.png') });

      // AC-08: Agent loop (START_AGENT) picks scoped-reader, scopes tools, rejects out-of-scope browser_act, shows attribution in TasksPanel
      const baseReqCount = fakeLLM.requests().length;
      fakeLLM.enqueueToolUse('use_skill', { slug: 'scoped-reader', reason: 'agent task' });
      fakeLLM.enqueueToolUse('browser_act', { action: 'click', target: 'x' });
      fakeLLM.enqueueText('Agent finished with scoped tools.', { delayMs: 600 });

      await sidecar.evaluate(async () => {
        void chrome.runtime.sendMessage({
          type: 'START_AGENT',
          payload: {
            taskId: 'agent-014-e2e',
            prompt: 'Read the page safely',
            skipInitialObservation: true,
            async: true,
          },
        });
      });

      await expect.poll(() => fakeLLM!.requests().length - baseReqCount, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
      await sidecar.getByLabel('More options').click();
      await sidecar.getByText('Tasks & Agents').click();
      await expect(sidecar.getByRole('dialog', { name: 'Tasks' })).toContainText('Using skill Scoped Reader', {
        timeout: 10_000,
      });
      await sidecar.screenshot({ path: resolve(shotBase, 'ac08-agent-path.png') });

      const agentReqs = fakeLLM.requests().slice(baseReqCount);
      expect(agentReqs.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(agentReqs[0].body.system || '')).toContain('- scoped-reader:');
      const step2Tools = (agentReqs[1].body.tools as Array<{ name: string }>).map((t) => t.name);
      expect(step2Tools).toEqual(['task_complete', 'browser_read', 'use_skill']);
      const step3Messages = JSON.stringify(agentReqs[2].body.messages);
      expect(step3Messages).toContain('not permitted in this mode');
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
