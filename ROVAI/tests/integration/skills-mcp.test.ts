/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';
import { startFakeMcp, type FakeMcpServer } from './fake-mcp';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-022-shots';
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

async function seedMcpSkills(page: Page, connectedServerId: string): Promise<void> {
  await page.evaluate(async (srvId: string) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readwrite');
      const store = tx.objectStore('skills');
      store.put({
        id: 'skill-missing-mcp',
        slug: 'missing-mcp',
        name: 'Missing MCP Lock',
        description: 'Requires an unconnected Linear server before running.',
        icon: 'wrench',
        invocation: 'both',
        kind: 'tools',
        instructions: 'Run get_issue against Linear.',
        allowedTools: [],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: {
          mcp: [
            {
              serverId: 'srv-not-connected-999',
              catalogId: 'linear',
              tools: [{ name: 'get_issue', class: 'read' }],
              optional: false,
            },
          ],
        },
        args: [],
        builtin: false,
        enabled: true,
        scope: 'user',
        createdAt: 1000,
        updatedAt: 1000,
      });
      store.put({
        id: 'skill-linear-triage',
        slug: 'triage-linear',
        name: 'Triage Linear',
        description: 'Triage issues on Linear with scoped MCP tools.',
        icon: 'wrench',
        invocation: 'both',
        kind: 'tools',
        instructions: 'Search issues, check details, and create follow-up issues.',
        allowedTools: [],
        matches: [],
        excludeMatches: [],
        siteOnly: false,
        suggest: true,
        surfaces: { contextMenu: [], inline: false, omnibox: false, ntp: false },
        files: [],
        requires: {
          mcp: [
            {
              serverId: srvId,
              catalogId: 'linear',
              tools: [
                { name: 'search_issues', class: 'read' },
                { name: 'get_issue', class: 'read' },
                { name: 'list_teams', class: 'read' },
                { name: 'create_issue', class: 'write' },
                { name: 'removed_legacy_tool', class: 'read' },
              ],
              optional: false,
            },
          ],
        },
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
  }, connectedServerId);
}

test.describe('022 skill-mcp-binding E2E', () => {
  let fakeLLM: FakeLLMServer | null = null;
  let fakeMcp: FakeMcpServer | null = null;

  test.afterEach(async () => {
    await fakeLLM?.stop();
    await fakeMcp?.stop();
    fakeLLM = null;
    fakeMcp = null;
  });

  test('AC-01, AC-02, AC-03, AC-04, AC-06: lock card, scoped MCP tools, write approval + remember, and drift UI', async () => {
    const userDataDir = `/tmp/rovai-022-e2e-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeLLM = await startFakeLLM();
    fakeMcp = await startFakeMcp();
    const ext = await launchExt(userDataDir);

    try {
      await seedProvider(ext.sw, fakeLLM.baseUrl);

      // 1. Options: add HTTP fake MCP server cleanly via real IPC handler
      const opts = await ext.context.newPage();
      await opts.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(opts.getByTestId('skills-new-btn')).toBeVisible({ timeout: 10_000 });

      const added = await opts.evaluate(async (url: string) => {
        return chrome.runtime.sendMessage({
          type: 'ADD_STDIO_MCP_SERVER',
          payload: { name: 'Linear', url, transport: 'http', enabled: true },
        }) as Promise<{ ok?: boolean; server?: { id: string; slug?: string } }>;
      }, fakeMcp.url);
      expect(added.ok).toBe(true);
      const serverId = added.server!.id;
      const slug = added.server!.slug || 'linear';

      await seedMcpSkills(opts, serverId);
      await opts.reload({ waitUntil: 'domcontentloaded' });

      // Verify AC-06: Connections section shows bound tools + unavailable drift warning for removed_legacy_tool
      await opts.getByTestId('skill-row-triage-linear').click();
      await opts.getByTestId('skill-connections-section').scrollIntoViewIfNeeded();
      await expect(opts.getByTestId('skill-mcp-drift')).toContainText('removed_legacy_tool');
      await opts.screenshot({ path: resolve(shotBase, 'ac06-connections-drift.png') });

      // Remove removed_legacy_tool & save via clean click? Wait — keep drift or test sidecar lock next; drift allows run with ok:true!
      // Open Sidecar page
      const sidecar = await ext.context.newPage();
      await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, {
        waitUntil: 'domcontentloaded',
      });
      const input = sidecar.locator('.message-textarea');
      await expect(input).toBeVisible({ timeout: 10_000 });

      // 2. AC-01: Run skill-missing-mcp -> Lock Card appears immediately with zero LLM calls
      await input.fill('/missing-mcp');
      await expect(sidecar.getByText('Missing MCP Lock')).toBeVisible({ timeout: 5_000 });
      await sidecar.getByText('Missing MCP Lock').first().click();
      await input.fill('Check PLAT-1 issue');
      await input.press('Enter');

      await expect(sidecar.getByTestId('skill-lock-card')).toBeVisible({ timeout: 10_000 });
      await expect(sidecar.getByTestId('skill-lock-connect')).toBeVisible();
      await expect(sidecar.getByTestId('skill-lock-rerun')).toBeVisible();
      await sidecar.screenshot({ path: resolve(shotBase, 'ac01-lock-card.png') });

      const preLockLlmReqs = fakeLLM
        .requests()
        .filter((r) => JSON.stringify(r.body || '').includes('Run get_issue against Linear.'));
      expect(preLockLlmReqs).toHaveLength(0);

      // Dismiss lock card and clear skill chip before running triage-linear
      await sidecar.getByRole('button', { name: 'Dismiss' }).click();
      await sidecar.getByRole('button', { name: 'Remove skill' }).click();

      // 3. AC-02 & AC-03: Select /triage-linear, read runs immediately, write prompts ApprovalCard -> Skip -> Approve+Remember
      await input.fill('/triage-linear');
      await expect(sidecar.getByText('Triage Linear')).toBeVisible({ timeout: 5_000 });
      await sidecar.getByText('Triage Linear').first().click();

      const readTool = `mcp__${slug}__search_issues`;
      const writeTool = `mcp__${slug}__create_issue`;
      fakeLLM.enqueueToolUse(readTool, { query: 'auth' }, { whenSystem: 'Search issues, check details' });
      fakeLLM.enqueueToolUse(writeTool, { title: 'Follow-up Auth' }, { whenSystem: 'Search issues, check details' });
      fakeLLM.enqueueText('Skipped write after reading PLAT-1.', { whenSystem: 'Search issues, check details' });

      await input.fill('Search auth issues and create follow-up');
      await input.press('Enter');

      // ApprovalCard must appear ONLY when write tool triggers, while read tool already ran
      await expect(sidecar.getByTestId('skill-approval-card')).toBeVisible({ timeout: 15_000 });
      expect(fakeMcp.calls().map((c) => c.name)).toEqual(['search_issues']);
      await sidecar.screenshot({ path: resolve(shotBase, 'ac03-approval-card.png') });

      // Click Skip -> write tool must NOT execute
      await sidecar.getByTestId('skill-approval-skip').click();
      await expect(sidecar.locator('body')).toContainText('Skipped write after reading PLAT-1.', { timeout: 10_000 });
      expect(fakeMcp.calls().map((c) => c.name)).toEqual(['search_issues']);

      // Assert scoped tools in LLM request: declared tools present, undeclared_secret_delete absent
      const scopedReq = fakeLLM
        .requests()
        .find((r) => JSON.stringify(r.body?.system || '').includes('Search issues, check details'));
      const toolNames = ((scopedReq?.body?.tools as Array<{ name: string }>) || []).map((t) => t.name);
      expect(toolNames).toContain(`mcp__${slug}__search_issues`);
      expect(toolNames).toContain(`mcp__${slug}__get_issue`);
      expect(toolNames).toContain(`mcp__${slug}__list_teams`);
      expect(toolNames).toContain(`mcp__${slug}__create_issue`);
      expect(toolNames).not.toContain(`mcp__${slug}__undeclared_secret_delete`);

      // 4. AC-03 + AC-04: Approve WITH "Don't ask again", then 2nd run skips ApprovalCard!
      fakeLLM.enqueueToolUse(writeTool, { title: 'Approved Issue 1' }, { whenSystem: 'Search issues, check details' });
      fakeLLM.enqueueText('Created Approved Issue 1.', { whenSystem: 'Search issues, check details' });

      await input.fill('Create Approved Issue 1 now');
      await input.press('Enter');
      await expect(sidecar.getByTestId('skill-approval-card')).toBeVisible({ timeout: 15_000 });
      await sidecar.getByTestId('skill-approval-remember').check();
      await sidecar.getByTestId('skill-approval-approve').click();
      await expect(sidecar.locator('body')).toContainText('Created Approved Issue 1.', { timeout: 10_000 });
      expect(fakeMcp.calls().filter((c) => c.name === 'create_issue')).toHaveLength(1);

      // Run 2nd turn — pre-approved create_issue runs immediately with NO ApprovalCard
      fakeLLM.enqueueToolUse(writeTool, { title: 'Preapproved Issue 2' }, { whenSystem: 'Search issues, check details' });
      fakeLLM.enqueueText('Created Preapproved Issue 2 automatically.', { whenSystem: 'Search issues, check details' });

      await input.fill('Create Preapproved Issue 2 automatically');
      await input.press('Enter');
      await expect(sidecar.locator('body')).toContainText('Created Preapproved Issue 2 automatically.', { timeout: 10_000 });
      await expect(sidecar.getByTestId('skill-approval-card')).toHaveCount(0);
      expect(fakeMcp.calls().filter((c) => c.name === 'create_issue')).toHaveLength(2);
      await sidecar.screenshot({ path: resolve(shotBase, 'ac02-scoped-run.png') });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
