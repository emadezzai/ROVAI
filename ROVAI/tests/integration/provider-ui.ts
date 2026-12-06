import type { Page } from '@playwright/test';

/** Adds a MiniMax provider through the real Settings → Model & AI form (the fake LLM speaks its Anthropic wire). */
export async function addMiniMaxProvider(page: Page, opts: { key: string; baseURL?: string; model?: string }): Promise<void> {
  await page.waitForSelector('[data-testid="provider-add"]');
  await page.click('[data-testid="provider-add"]');
  await page.selectOption('[data-testid="provider-select"]', 'minimax');
  if (opts.baseURL) {
    // The base URL is an optional setting, folded under "Advanced settings".
    await page.click('[data-testid="provider-advanced"] summary');
    await page.fill('[data-testid="field-baseURL"]', opts.baseURL);
  }
  await page.fill('[data-testid="secret-apiKey"]', opts.key);
  await page.fill('[data-testid="model-input"]', opts.model ?? 'MiniMax-M3');
  await page.click('[data-testid="provider-save"]');
  await page.waitForSelector('[data-testid="provider-minimax"]');
}
