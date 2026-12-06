import { test, expect, chromium } from '@playwright/test';
import http from 'node:http';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { setExtensionStorage } from './fake-llm';

const distDir = resolve(process.cwd(), 'dist');
const userDataDir = '/tmp/rovai-mobbin-modal-pw';

function startMockMobbinServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolvePromise) => {
    const server = http.createServer((req, res) => {
      if (req.url?.startsWith('/duolingo-screens')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!DOCTYPE html>
          <html><head><title>Duolingo — Mobbin</title></head>
          <body style="font-family:sans-serif;padding:40px;background:#111;color:#fff;">
            <h1>Duolingo Web App Design Screens</h1>
            <p id="duolingo-loaded">Showing 142 Duolingo UI flows and onboarding screens.</p>
          </body></html>`);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html>
        <html><head><title>Discover Web Apps | Mobbin</title></head>
        <body style="font-family:sans-serif;padding:40px;background:#111;color:#fff;">
          <header>
            <button id="open-search" type="button" style="padding:10px 18px;border-radius:999px;">Search Web...</button>
          </header>
          <div id="search-modal" hidden style="margin-top:24px;padding:24px;background:#222;border-radius:16px;">
            <input id="modal-input" type="text" placeholder="Search Web..." />
            <div style="margin-top:12px;">
              <button id="pick-duolingo" type="button" onclick="window.location.href='/duolingo-screens'">Duolingo</button>
            </div>
          </div>
          <script>
            document.getElementById('open-search').addEventListener('click', () => {
              document.getElementById('search-modal').hidden = false;
            });
          </script>
        </body></html>`);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolvePromise({
        url: `http://127.0.0.1:${addr.port}/discover/apps/web/latest`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

function sendAnthropicSse(
  res: http.ServerResponse,
  opts: { text?: string; toolUse?: { id: string; name: string; input: Record<string, unknown> } },
): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const writeEv = (ev: string, data: unknown) => {
    res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  writeEv('message_start', {
    type: 'message_start',
    message: {
      id: `msg_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      content: [],
      model: 'MiniMax-M2.7',
      stop_reason: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  });
  if (opts.toolUse) {
    writeEv('content_block_start', {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'tool_use', id: opts.toolUse.id, name: opts.toolUse.name, input: {} },
    });
    writeEv('content_block_delta', {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'input_json_delta', partial_json: JSON.stringify(opts.toolUse.input) },
    });
    writeEv('content_block_stop', { type: 'content_block_stop', index: 0 });
    writeEv('message_delta', {
      type: 'message_delta',
      delta: { stop_reason: 'tool_use', stop_sequence: null },
      usage: { output_tokens: 20 },
    });
  } else {
    writeEv('content_block_start', {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '' },
    });
    writeEv('content_block_delta', {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: opts.text ?? '' },
    });
    writeEv('content_block_stop', { type: 'content_block_stop', index: 0 });
    writeEv('message_delta', {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 20 },
    });
  }
  writeEv('message_stop', { type: 'message_stop' });
  res.end();
}

test('Mobbin multi-step search modal completes end-to-end on strict text-only LLM without stopping', async () => {
  test.setTimeout(90_000);
  if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build` first.');
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });

  const mobbin = await startMockMobbinServer();

  let step = 0;
  let sawImageRejectionAndRetry = false;
  let sawConsecutiveUserRoles = false;

  const llmServer = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
        messages?: Array<{ role: string; content: unknown }>;
        tools?: unknown[];
      };
      // Ignore background non-agent helper calls (e.g. empty-state page suggestions)
      if (!Array.isArray(parsed.tools) || parsed.tools.length === 0) {
        sendAnthropicSse(res, { text: '[]' });
        return;
      }
      const messages = parsed.messages ?? [];
      for (let i = 1; i < messages.length; i++) {
        if (messages[i].role === 'user' && messages[i - 1].role === 'user') {
          sawConsecutiveUserRoles = true;
        }
      }
      const hasImage = messages.some(
        (m) =>
          Array.isArray(m.content) &&
          m.content.some(
            (b: unknown) => typeof b === 'object' && b !== null && (b as { type?: string }).type === 'image',
          ),
      );
      if (hasImage) {
        sawImageRejectionAndRetry = true;
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            type: 'error',
            error: { type: 'invalid_request_error', message: 'This model does not support image inputs.' },
          }),
        );
        return;
      }

      step += 1;
      if (step === 1) {
        sendAnthropicSse(res, {
          toolUse: {
            id: 'call_open_search',
            name: 'browser_act',
            input: { action: 'click', target: { text: 'Search Web...' } },
          },
        });
        return;
      }
      if (step === 2) {
        sendAnthropicSse(res, {
          toolUse: {
            id: 'call_pick_duolingo',
            name: 'browser_act',
            input: { action: 'click', target: { text: 'Duolingo' } },
          },
        });
        return;
      }
      if (step === 3) {
        sendAnthropicSse(res, {
          text: 'تم فتح الصورة.',
        });
        return;
      }
      sendAnthropicSse(res, { text: 'تم فتح الصورة.' });
    });
  });

  const llmBaseUrl = await new Promise<string>((resolvePromise) => {
    llmServer.listen(0, '127.0.0.1', () => {
      const addr = llmServer.address() as { port: number };
      resolvePromise(`http://127.0.0.1:${addr.port}`);
    });
  });

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: [
      '--headless=new',
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      '--no-sandbox',
    ],
  });

  try {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15_000 });
    const extId = new URL(sw.url()).host;

    await setExtensionStorage(sw, 'local', {
      'llm.apiKey': 'sk-ant-mobbin-test-key',
      'llm.baseUrl': llmBaseUrl,
      'llm.model': 'MiniMax-M2.7',
    });

    const page = await context.newPage();
    await page.goto(mobbin.url);
    await page.waitForSelector('#open-search', { timeout: 10_000 });
    const mobbinTabId = await sw.evaluate(async (u: string) => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((t) => t.url === u)?.id ?? null;
    }, mobbin.url);

    const sidecar = await context.newPage();
    await sidecar.goto(`chrome-extension://${extId}/src/sidecar/index.html?tabId=${mobbinTabId ?? ''}`);
    await sidecar.waitForSelector('.message-textarea', { timeout: 10_000 });
    await sidecar.waitForTimeout(400);

    // Track whether the extension EVER invokes chrome.debugger.attach during the task
    await sw.evaluate(() => {
      const w = globalThis as unknown as { __rovaiAttachCount?: number };
      w.__rovaiAttachCount = 0;
      const orig = chrome.debugger.attach.bind(chrome.debugger);
      chrome.debugger.attach = ((target: chrome.debugger.Debuggee, version: string) => {
        w.__rovaiAttachCount = (w.__rovaiAttachCount ?? 0) + 1;
        return orig(target, version);
      }) as typeof chrome.debugger.attach;
    });

    await sidecar.fill('.message-textarea', 'هات لي تطبيق Duolingo من الموقع ده.');
    await sidecar.click('.send-button');

    // Verify Mobbin navigated to /duolingo-screens in the SAME tab (did NOT stop at search modal!)
    await expect(page).toHaveURL(/\/duolingo-screens/, { timeout: 25_000 });
    await expect(page.locator('#duolingo-loaded')).toBeVisible({ timeout: 10_000 });

    // Verify Sidecar stopped cleanly (no infinite dots / red stop button stuck!)
    await expect(sidecar.locator('.message-row.assistant .markdown-content').last()).toContainText(
      'تم فتح الصورة.',
      { timeout: 15_000 },
    );
    await expect(sidecar.locator('.send-button.stop')).toHaveCount(0, { timeout: 10_000 });
    await expect(sidecar.locator('.streaming-dots')).toHaveCount(0, { timeout: 10_000 });

    // Verify ROVAI NEVER called chrome.debugger.attach (no "started debugging this browser" banner!)
    const attachCount = await sw.evaluate(
      () => (globalThis as unknown as { __rovaiAttachCount?: number }).__rovaiAttachCount ?? -1,
    );
    expect(attachCount).toBe(0);

    // Verify ImageLightbox opens cleanly when clicking an image inside Sidecar
    await sidecar.evaluate(() => {
      const img = document.createElement('img');
      img.className = 'msg-screenshot';
      img.alt = 'Duolingo Screen';
      img.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
      document.querySelector('.message-row.assistant .markdown-content')?.appendChild(img);
    });
    await sidecar.locator('.message-row.assistant img.msg-screenshot').last().click();
    await expect(sidecar.locator('[data-testid="image-lightbox"]')).toBeVisible({ timeout: 5_000 });
    await sidecar.locator('[data-testid="lightbox-close"]').click();
    await expect(sidecar.locator('[data-testid="image-lightbox"]')).toHaveCount(0);

    // Verify no HISTORY popup appeared above the empty composer
    await expect(sidecar.locator('.autosuggest-list')).toHaveCount(0);

    // Verify strict role alternation held and text-only image fallback recovered seamlessly!
    expect(sawConsecutiveUserRoles).toBe(false);
    expect(sawImageRejectionAndRetry).toBe(true);
  } finally {
    await context.close();
    await new Promise<void>((r) => llmServer.close(() => r()));
    await mobbin.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
