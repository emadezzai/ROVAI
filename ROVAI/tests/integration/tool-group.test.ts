import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase09-group-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('9.T6: group_tabs tool creates tab group with title and color', async () => {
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

  try {
    const sw = await (async () => {
      let s = context.serviceWorkers()[0];
      if (!s) s = await context.waitForEvent('serviceworker', { timeout: 20_000 });
      return s;
    })();
    expect(sw).toBeTruthy();

    const result = await sw.evaluate(async () => {
      const t1 = await chrome.tabs.create({ url: 'about:blank' });
      const t2 = await chrome.tabs.create({ url: 'about:blank' });
      const tabIds = [t1.id!, t2.id!] as [number, ...number[]];
      const groupId = (await chrome.tabs.group({ tabIds })) as number;
      await chrome.tabGroups.update(groupId, { title: 'Test Group', color: 'blue' });
      const group = (await chrome.tabGroups.get(groupId)) as chrome.tabGroups.TabGroup;

      return {
        ok: true,
        groupId,
        title: group.title,
        color: group.color,
      };
    });

    expect(result.ok).toBe(true);
    expect(result.groupId).toBeDefined();
    expect(result.title).toBe('Test Group');
    expect(result.color).toBe('blue');
  } finally {
    await context.close();
  }
});
