import { test, expect } from '@playwright/test';

test('sanity: chromium can launch and load about:blank', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('about:blank');
  const title = await page.title();
  expect(title).toBe('');
  await ctx.close();
});
