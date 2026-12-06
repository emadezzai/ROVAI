// emad 002 — NTP background-agent live test.
// Drives a real USER_ASK from the actual New Tab chat page through the mock
// LLM and asserts the agent works on background tabs without ever touching or
// navigating the NTP tab.
import { test, expect, chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { startTestServer } from './harness';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const userDataDir = `/tmp/rovai-ntp-bg-${Date.now()}`;

if (!existsSync(distDir)) {
  throw new Error(`dist/ not found — run \`npm run build\``);
}
mkdirSync(userDataDir, { recursive: true });

test('NTP ask: agent opens background tabs, NTP tab stays put, answer renders in page', async () => {
  const server = await startTestServer(`<!DOCTYPE html><html><head><title>BG Target</title></head><body><h1>bg page</h1></body></html>`);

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
    const sw =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent('serviceworker', { timeout: 20_000 }));
    const extId = sw.url().match(/chrome-extension:\/\/([a-z]+)\//)![1];
    const ntpUrl = `chrome-extension://${extId}/src/ntp/index.html`;

    // Mock LLM credentials so stream() takes its deterministic mock path.
    await sw.evaluate(async () => {
      // getLLMConfig prefers chrome.storage.session over local — seed both.
      await chrome.storage.session.set({ 'llm.apiKey': 'mock', 'llm.model': 'mock' });
      await chrome.storage.local.set({ 'llm.apiKey': 'mock', 'llm.model': 'mock' });
    });

    const ntpPage = await context.newPage();
    await ntpPage.goto(ntpUrl);
    await ntpPage.waitForLoadState('domcontentloaded');
    await ntpPage.waitForTimeout(500);

    const ntpTabId = await ntpPage.evaluate(async () => (await chrome.tabs.getCurrent())?.id);
    expect(ntpTabId).toBeTruthy();

    // Ask through the real page input → handleAsk → askAssistant → USER_ASK.
    const input = ntpPage.locator('input').first();
    await input.fill(`mocktool:browser_navigate ${server.url}`);
    await input.press('Enter');

    // The mock model calls `navigate` (opens a background tab) then streams a
    // text reply; wait for the rendered assistant message in the NTP itself.
    await ntpPage.waitForSelector('text=Simulated model response', { timeout: 30_000 });

    const state = await ntpPage.evaluate(async (ntpId) => {
      const tabs = await chrome.tabs.query({});
      const ntp = await chrome.tabs.get(ntpId!);
      const active = tabs.find((t) => t.active && t.windowId === ntp.windowId);
      return {
        ntpUrl: ntp.url,
        ntpActive: ntp.active,
        activeTabId: active?.id,
        tabs: tabs.map((t) => ({ id: t.id, url: t.url, active: t.active })),
      };
    }, ntpTabId);

    // AC-03: the NTP tab was never navigated away from the chat page.
    expect(state.ntpUrl).toBe(ntpUrl);
    // AC-01: it is still the focused tab — the background open did not steal focus.
    expect(state.ntpActive).toBe(true);
    expect(state.activeTabId).toBe(ntpTabId);
    // AC-01/D-01: the agent opened the target URL in an inactive background tab.
    const bg = state.tabs.find((t) => t.url?.startsWith(server.url));
    expect(bg, 'background tab with target URL should exist').toBeTruthy();
    expect(bg!.active).toBe(false);
  } finally {
    await context.close();
    await server.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
