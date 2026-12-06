import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = '/tmp/rovai-phase11-group-pw';

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

test('11.T5: Integration test — create 3 tabs, group them with title/color, and list groups', async () => {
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
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
    expect(sw).toBeTruthy();

    const groupResult = await sw.evaluate(async () => {
      // 1. Open 3 tabs
      const t1 = await chrome.tabs.create({ url: 'about:blank', active: false });
      const t2 = await chrome.tabs.create({ url: 'about:blank', active: false });
      const t3 = await chrome.tabs.create({ url: 'about:blank', active: false });
      const tabIds = [t1.id!, t2.id!, t3.id!] as [number, ...number[]];

      // 2. Create tab group
      const groupId = (await chrome.tabs.group({ tabIds })) as number;
      await chrome.tabGroups.update(groupId, { title: 'Phase 11 Group', color: 'purple' });

      // 3. Query group and its tabs
      const group = await chrome.tabGroups.get(groupId);
      const groupTabs = await chrome.tabs.query({ groupId });

      // Clean up
      await chrome.tabs.remove(tabIds);

      return {
        groupId,
        title: group.title,
        color: group.color,
        tabCount: groupTabs.length,
      };
    });

    expect(groupResult.groupId).toBeDefined();
    expect(groupResult.title).toBe('Phase 11 Group');
    expect(groupResult.color).toBe('purple');
    expect(groupResult.tabCount).toBe(3);
  } finally {
    await context.close();
  }
});
