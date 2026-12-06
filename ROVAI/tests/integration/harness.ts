import http from 'node:http';
import type { BrowserContext, Worker } from '@playwright/test';

export interface TestServer {
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startTestServer(html: string): Promise<TestServer> {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(html);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address() as { port: number };
  const port = address.port;
  const url = `http://127.0.0.1:${port}/test`;

  return {
    port,
    url,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export async function getTabIdForUrl(sw: Worker, urlSubstr: string): Promise<number> {
  const tabId = await sw.evaluate(async (match) => {
    const tabs = await chrome.tabs.query({});
    const found = tabs.find((t) => t.url && t.url.includes(match));
    return found?.id ?? null;
  }, urlSubstr);

  if (!tabId) {
    throw new Error(`Tab not found in SW for url matching: ${urlSubstr}`);
  }
  return tabId;
}

export async function sendToolCall(
  sw: Worker,
  tabId: number,
  action: string,
  args: Record<string, unknown> = {},
): Promise<any> {
  return await sw.evaluate(
    async ({ id, actionName, actionArgs }) => {
      return await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          id,
          {
            type: 'CALL_TOOL',
            payload: { action: actionName, args: actionArgs },
          },
          (response) => resolve(response),
        );
      });
    },
    { id: tabId, actionName: action, actionArgs: args },
  );
}

export async function killServiceWorker(context: BrowserContext): Promise<void> {
  const page = context.pages()[0] ?? (await context.newPage());
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.stopAllWorkers');
  } finally {
    await cdp.detach().catch(() => {});
  }
}

export async function waitForNewServiceWorker(
  context: BrowserContext,
  timeoutMs = 15_000,
): Promise<Worker> {
  const existing = context.serviceWorkers()[0];
  if (existing) return existing;
  return await context.waitForEvent('serviceworker', { timeout: timeoutMs });
}
