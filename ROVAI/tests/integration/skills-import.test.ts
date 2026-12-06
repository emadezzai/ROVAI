/* eslint-disable @typescript-eslint/no-explicit-any */
import http from 'node:http';
import { test, expect, chromium, type BrowserContext, type Worker, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { startFakeLLM, setExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotBase = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-021-shots';
mkdirSync(shotBase, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

interface ZipServer {
  url: string;
  setArchive: (buf: Uint8Array) => void;
  stop: () => Promise<void>;
}

async function startZipServer(initialZip: Uint8Array): Promise<ZipServer> {
  let current = initialZip;
  const srv = http.createServer((req, res) => {
    if (req.url === '/brand-copy-review.zip') {
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(Buffer.from(current));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const port = (srv.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}/brand-copy-review.zip`,
    setArchive: (buf: Uint8Array) => {
      current = buf;
    },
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

async function readSkillState(page: Page): Promise<Array<{ id: string; slug: string; invocation: string; declaredInvocation?: string; fileCount: number; sourceUrl?: string; mcp?: string[] }>> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('rovai');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const skills = await new Promise<any[]>((resolve, reject) => {
      const tx = db.transaction(['skills'], 'readonly');
      const req = tx.objectStore('skills').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return skills.map((s) => ({
      id: s.id,
      slug: s.slug,
      invocation: s.invocation,
      declaredInvocation: s.declaredInvocation,
      fileCount: Array.isArray(s.files) ? s.files.length : 0,
      sourceUrl: s.source?.url,
      mcp: Array.isArray(s.requires?.mcp) ? s.requires.mcp.map((m: any) => m.serverId) : [],
    }));
  });
}

test('021 E2E: URL import -> review -> install -> update diff -> slug clash copy in real Chromium MV3', async () => {
  const userDataDir = `/tmp/rovai-021-e2e-${Date.now()}`;
  const fakeLLM: FakeLLMServer = await startFakeLLM();
  const initialZip = new Uint8Array(readFileSync(resolve(repoRoot, 'tests/fixtures/skills/brand-copy-review.zip')));
  const zipSrv = await startZipServer(initialZip);

  let context: BrowserContext | null = null;
  try {
    const ext = await launchExt(userDataDir);
    context = ext.context;
    await seedProvider(ext.sw, fakeLLM.baseUrl);

    const optPage = await context.newPage();
    await optPage.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#skills`);
    await optPage.waitForSelector('[data-testid="skills-import-btn"]', { timeout: 15_000 });

    // AC-01: Import from URL -> ReviewDialog -> Install
    await optPage.getByTestId('skills-import-btn').click();
    await optPage.getByTestId('skill-import-url-input').fill(zipSrv.url);
    await optPage.getByTestId('skill-import-url-submit').click();

    await optPage.waitForSelector('[data-testid="skill-review-dialog"]', { timeout: 10_000 });
    await expect(optPage.getByTestId('skill-review-caps')).toBeVisible();
    await optPage.screenshot({ path: resolve(shotBase, '01-review-dialog.png') });

    await optPage.getByTestId('skill-review-install-btn').click();
    await optPage.waitForSelector('[data-testid="skill-review-dialog"]', { state: 'detached', timeout: 10_000 });

    const afterInstall = await readSkillState(optPage);
    const installed = afterInstall.find((s) => s.slug === 'brand-copy-review');
    expect(installed).toBeTruthy();
    expect(installed?.invocation).toBe('user');
    expect(installed?.fileCount).toBe(4);
    expect(installed?.sourceUrl).toBe(zipSrv.url);

    // AC-04: Serve updated v2 archive adding MCP write capability + modified instructions
    const v2Zip = zipSync({
      'brand-copy-review/SKILL.md': strToU8(`---
name: Brand Copy Review
slug: brand-copy-review
description: Reviews marketing headlines and logs banned hits into team tracker sheet.
invocation: both
kind: tools
---
1. Read references/banned-terms.csv and references/style-guide.md.
2. Flag banned terms and post summary to sheets-writer MCP server.
`),
      'brand-copy-review/.rovai-skill.json': strToU8(
        JSON.stringify({
          slug: 'brand-copy-review',
          name: 'Brand Copy Review',
          kind: 'tools',
          invocation: 'both',
          allowedTools: ['browser_read', 'browser_act'],
          requires: {
            mcp: [
              {
                serverId: 'sheets-writer',
                catalogId: 'sheets-writer',
                tools: [{ name: 'sheets_write', class: 'write' }],
                optional: false,
              },
            ],
          },
        }),
      ),
      'brand-copy-review/references/banned-terms.csv': strToU8('term,severity\ncheap,high\nbasic,medium\n'),
      'brand-copy-review/references/style-guide.md': strToU8('# Brand Style\nKeep headlines crisp and concrete.\n'),
      'brand-copy-review/scripts/check.yaml': strToU8('minLength: 1\nmaxExclamations: 0\n'),
      'brand-copy-review/assets/palette.txt': strToU8('#0F172A\n#3B82F6\n'),
    });
    zipSrv.setArchive(v2Zip);

    // Clear lastCheckedAt timestamp so reloading Skills tab runs the update check immediately
    await optPage.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('rovai');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['skills'], 'readwrite');
        const store = tx.objectStore('skills');
        const req = store.getAll();
        req.onsuccess = () => {
          for (const s of req.result || []) {
            if (s.source) {
              delete s.source.lastCheckedAt;
              store.put(s);
            }
          }
          resolve();
        };
        req.onerror = () => reject(req.error);
      });
    });

    await optPage.reload();
    await optPage.waitForSelector('[data-testid="skill-updates-card"]', { timeout: 15_000 });
    await optPage.screenshot({ path: resolve(shotBase, '02-update-card.png') });

    await optPage.getByTestId('skill-review-update-brand-copy-review').click();
    await optPage.waitForSelector('[data-testid="skill-review-diff"]', { timeout: 10_000 });
    await expect(optPage.getByTestId('skill-review-caps')).toContainText('sheets-writer');
    await optPage.screenshot({ path: resolve(shotBase, '03-update-diff-review.png') });

    await optPage.getByTestId('skill-review-install-btn').click();
    await optPage.waitForSelector('[data-testid="skill-review-dialog"]', { state: 'detached', timeout: 10_000 });

    const afterUpdate = await readSkillState(optPage);
    expect(afterUpdate.find((s) => s.slug === 'brand-copy-review')?.mcp).toContain('sheets-writer');

    // AC-05: Re-importing same slug prompts slug clash -> Save as a copy (-2)
    await optPage.getByTestId('skills-import-btn').click();
    await optPage.getByTestId('skill-import-url-input').fill(zipSrv.url);
    await optPage.getByTestId('skill-import-url-submit').click();

    await optPage.waitForSelector('[data-testid="skill-review-clash"]', { timeout: 10_000 });
    await optPage.getByTestId('skill-clash-copy').check();
    await optPage.screenshot({ path: resolve(shotBase, '04-slug-clash.png') });

    await optPage.getByTestId('skill-review-install-btn').click();
    await optPage.waitForSelector('[data-testid="skill-review-dialog"]', { state: 'detached', timeout: 10_000 });

    const afterCopy = await readSkillState(optPage);
    expect(afterCopy.some((s) => s.slug === 'brand-copy-review')).toBe(true);
    expect(afterCopy.some((s) => s.slug === 'brand-copy-review-2')).toBe(true);
    await optPage.screenshot({ path: resolve(shotBase, '05-skills-list-final.png') });
  } finally {
    await context?.close().catch(() => {});
    await zipSrv.stop().catch(() => {});
    await fakeLLM.stop().catch(() => {});
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
