/* eslint-disable @typescript-eslint/no-explicit-any */
import { test, expect, chromium, type BrowserContext, type Worker } from '@playwright/test';
import http from 'node:http';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { startFakeLLM, setExtensionStorage, dumpExtensionStorage, type FakeLLMServer } from './fake-llm';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');
const shotDir = process.env['SCREENSHOT_DIR'] || '/tmp/rovai-013-shots';
mkdirSync(shotDir, { recursive: true });
if (!existsSync(distDir)) throw new Error('dist/ not found — run `npm run build`');

async function launchExt(userDataDir: string): Promise<{ context: BrowserContext; sw: Worker; extensionId: string }> {
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${distDir}`, `--load-extension=${distDir}`, '--headless=new', '--no-sandbox', '--disable-gpu'],
  });
  let sw = context.serviceWorkers()[0];
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20_000 });
  return { context, sw, extensionId: sw.url().split('/')[2] };
}

/** A minimal OpenAI-compatible chat server: what any `openai-compatible` provider talks to. */
async function startFakeOpenAI(reply: string) {
  const requests: Array<{ url: string; auth: string | undefined; model: unknown }> = [];
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' });
      return void res.end();
    }
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(Buffer.from(c)));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      requests.push({ url: req.url || '', auth: req.headers.authorization, model: body.model });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' });
      const base = { id: 'c1', object: 'chat.completion.chunk', created: 1, model: body.model };
      const send = (delta: object, finish: string | null = null) =>
        res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      send({ role: 'assistant', content: '' });
      send({ content: reply });
      send({}, 'stop');
      res.write(`data: ${JSON.stringify({ ...base, choices: [], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  return { baseUrl: `http://127.0.0.1:${port}/v1`, requests, stop: () => new Promise<void>((r) => server.close(() => r())) };
}

async function ask(ext: { context: BrowserContext; extensionId: string }, text: string, expected: string) {
  const sidecar = await ext.context.newPage();
  await sidecar.goto(`chrome-extension://${ext.extensionId}/src/sidecar/index.html`, { waitUntil: 'domcontentloaded' });
  const input = sidecar.locator('.message-textarea');
  await expect(input).toBeVisible({ timeout: 10_000 });
  await input.fill(text);
  await input.press('Enter');
  await expect(sidecar.locator('body')).toContainText(expected, { timeout: 15_000 });
  return sidecar;
}

test.describe('013 multi-provider', () => {
  let fakeA: FakeLLMServer | null = null;
  let fakeB: Awaited<ReturnType<typeof startFakeOpenAI>> | null = null;

  test.afterEach(async () => {
    await fakeA?.stop();
    await fakeB?.stop();
    fakeA = null;
    fakeB = null;
  });

  test('AC-05: switching the Chat slot in Settings moves requests to the other provider', async () => {
    const userDataDir = `/tmp/rovai-013-switch-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeA = await startFakeLLM();
    fakeB = await startFakeOpenAI('Hello from provider B');
    const ext = await launchExt(userDataDir);
    try {
      // Two providers, as the Settings screen would save them. A speaks the Anthropic wire (MiniMax), B the OpenAI wire.
      await setExtensionStorage(ext.sw, 'local', {
        'providers.v1': {
          entries: [
            { id: 'minimax', provider: 'minimax', settings: { baseURL: `${fakeA.baseUrl}/v1` }, auth: 'apiKey', status: 'ready' },
            { id: 'compat', provider: 'openai-compatible', settings: { baseURL: fakeB.baseUrl }, auth: 'apiKey', status: 'ready' },
          ],
          slots: {
            chat: { entryId: 'minimax', modelId: 'MiniMax-M3' },
            agent: { entryId: 'minimax', modelId: 'MiniMax-M3' },
            fast: { entryId: 'minimax', modelId: 'MiniMax-M3' },
          },
        },
        'providers.v1.secrets': { minimax: { apiKey: 'sk-A-1234567890' }, compat: { apiKey: 'sk-B-1234567890' } },
        'providers.migrated': 1,
      });

      fakeA.enqueueText('Hello from provider A');
      const first = await ask(ext, 'hi there', 'Hello from provider A');
      expect(fakeA.requests().length).toBeGreaterThan(0);
      expect(fakeB.requests.filter((r) => r.url.includes('/chat/completions')).length).toBe(0);
      await first.screenshot({ path: resolve(shotDir, 'before-switch-provider-A.png') });
      await first.close();

      // Switch the Chat slot through the real Settings UI.
      const options = await ext.context.newPage();
      await options.goto(`chrome-extension://${ext.extensionId}/src/options/options.html`, { waitUntil: 'domcontentloaded' });
      await options.getByText('Model & AI').first().click();
      const providerSelect = options.getByTestId('slot-chat-provider');
      await expect(providerSelect).toBeVisible({ timeout: 10_000 });
      await providerSelect.selectOption('compat');
      const model = options.getByTestId('slot-chat-model');
      await expect(model).toBeVisible();
      await model.fill('compat-model-2');
      await model.blur();
      await expect.poll(async () => (await dumpExtensionStorage(ext.sw)).local['providers.v1'] as any).toMatchObject({
        slots: { chat: { entryId: 'compat', modelId: 'compat-model-2' } },
      });
      await options.screenshot({ path: resolve(shotDir, 'settings-chat-slot-provider-B.png'), fullPage: true });
      await options.close();

      const countA = fakeA.requests().length;
      const second = await ask(ext, 'hello again', 'Hello from provider B');
      await second.screenshot({ path: resolve(shotDir, 'after-switch-provider-B.png') });
      expect(fakeA.requests().length).toBe(countA);
      // Settings also lists models with the key (GET /models); the chat call is the POST to /chat/completions.
      const chatCalls = fakeB.requests.filter((r) => r.url.includes('/chat/completions'));
      expect(chatCalls.length).toBeGreaterThan(0);
      expect(chatCalls[0]).toMatchObject({ auth: 'Bearer sk-B-1234567890', model: 'compat-model-2' });
      writeFileSync(resolve(shotDir, 'network-log.txt'), JSON.stringify({ providerA: fakeA.requests().map((r) => r.url), providerB: fakeB.requests }, null, 2));
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-06: an old single-key profile becomes a MiniMax provider and still chats', async () => {
    const userDataDir = `/tmp/rovai-013-migrate-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    fakeA = await startFakeLLM();
    const ext = await launchExt(userDataDir);
    try {
      const before = await dumpExtensionStorage(ext.sw);
      await setExtensionStorage(ext.sw, 'local', { 'llm.apiKey': 'sk-legacy-1234567890', 'llm.baseUrl': fakeA.baseUrl, 'llm.model': 'MiniMax-M3' });
      await expect
        .poll(async () => ((await dumpExtensionStorage(ext.sw)).local['providers.migrated'] as number | undefined) ?? 0, { timeout: 10_000 })
        .toBe(1);
      const after = await dumpExtensionStorage(ext.sw);
      const redact = (s: any) => JSON.parse(JSON.stringify(s, (k, v) => (/apiKey/i.test(k) && typeof v === 'string' ? `••••${v.slice(-4)}` : v)));
      writeFileSync(resolve(shotDir, 'before-storage.txt'), JSON.stringify(redact(before.local), null, 2));
      writeFileSync(resolve(shotDir, 'after-storage.txt'), JSON.stringify(redact(after.local), null, 2));

      const state = after.local['providers.v1'] as any;
      expect(state.entries.map((e: any) => e.id)).toEqual(['minimax']);
      expect(state.slots.chat).toEqual({ entryId: 'minimax', modelId: 'MiniMax-M3' });

      fakeA.enqueueText('Still works after migration');
      const sidecar = await ask(ext, 'ping', 'Still works after migration');
      await sidecar.screenshot({ path: resolve(shotDir, 'screenshot.png') });
      expect(fakeA.lastRequest()?.headers['x-api-key']).toBe('sk-legacy-1234567890');
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  test('AC-03: the Image slot only offers providers that can make images', async () => {
    const userDataDir = `/tmp/rovai-013-capability-${Date.now()}`;
    mkdirSync(userDataDir, { recursive: true });
    const ext = await launchExt(userDataDir);
    try {
      await setExtensionStorage(ext.sw, 'local', {
        'providers.v1': {
          entries: [
            { id: 'openai', provider: 'openai', settings: {}, auth: 'apiKey', status: 'ready' },
            { id: 'anthropic', provider: 'anthropic', settings: {}, auth: 'apiKey', status: 'ready' },
          ],
          slots: { chat: { entryId: 'anthropic', modelId: 'claude-x' } },
        },
        'providers.v1.secrets': { openai: { apiKey: 'sk-O-1234567890' }, anthropic: { apiKey: 'sk-N-1234567890' } },
        'providers.migrated': 1,
      });
      const options = await ext.context.newPage();
      await options.goto(`chrome-extension://${ext.extensionId}/src/options/options.html#model`, { waitUntil: 'domcontentloaded' });
      await expect(options.getByTestId('slot-chat-provider')).toBeVisible({ timeout: 10_000 });
      await options.getByTestId('more-slots').locator('summary').click();
      await expect(options.getByTestId('slot-image-provider')).toBeVisible();
      const image = await options.locator('[data-testid="slot-image-provider"] option').allTextContents();
      const chat = await options.locator('[data-testid="slot-chat-provider"] option').allTextContents();
      expect(image).toEqual(['(none)', 'OpenAI']);
      expect(chat).toEqual(['(none)', 'OpenAI', 'Anthropic']);
      await options.screenshot({ path: resolve(shotDir, 'screenshot.png'), fullPage: true });
    } finally {
      await ext.context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
