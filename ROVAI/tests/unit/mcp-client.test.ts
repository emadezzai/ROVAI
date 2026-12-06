import { describe, it, expect, afterEach, vi } from 'vitest';
import { McpHttpClient, McpError } from '../../src/background/mcp/client';

/* eslint-disable @typescript-eslint/no-explicit-any */
function jsonRes(obj: unknown, headers: Record<string, string> = {}): any {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'Content-Type': 'application/json', ...headers }),
    json: async (): Promise<unknown> => obj,
    text: async (): Promise<string> => JSON.stringify(obj),
  };
}

function sseRes(body: string, headers: Record<string, string> = {}): any {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'Content-Type': 'text/event-stream', ...headers }),
    text: async (): Promise<string> => body,
    body: null,
  };
}

describe('McpHttpClient', () => {
  afterEach(() => vi.restoreAllMocks());

  it('initialize → notifications/initialized → tools/list', async () => {
    const calls: any[] = [];
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      const req = JSON.parse(init.body);
      calls.push(req.method);
      if (req.method === 'initialize') {
        return jsonRes(
          { jsonrpc: '2.0', id: req.id, result: { serverInfo: { name: 'demo', version: '1.0' } } },
          { 'Mcp-Session-Id': 'sess-1' },
        );
      }
      if (req.method === 'notifications/initialized') return jsonRes({});
      if (req.method === 'tools/list') {
        return jsonRes({
          jsonrpc: '2.0',
          id: req.id,
          result: { tools: [{ name: 'echo', description: 'echo it', inputSchema: { type: 'object' } }] },
        });
      }
      throw new Error(`unexpected ${req.method}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new McpHttpClient({ url: 'https://x.test/mcp' });
    const info = await client.connect();
    expect(info.serverName).toBe('demo');
    const tools = await client.listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe('echo');
    expect(calls).toContain('initialize');
    expect(calls).toContain('notifications/initialized');
    // session id echoed on later requests
    const listInit = fetchMock.mock.calls.find((c) => JSON.parse(c[1].body).method === 'tools/list')![1];
    expect(listInit.headers['Mcp-Session-Id']).toBe('sess-1');
  });

  it('reads a tools/call result delivered as SSE', async () => {
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      const req = JSON.parse(init.body);
      if (req.method === 'initialize') return jsonRes({ jsonrpc: '2.0', id: req.id, result: {} });
      if (req.method === 'notifications/initialized') return jsonRes({});
      if (req.method === 'tools/call') {
        return sseRes(
          `event: message\ndata: {"jsonrpc":"2.0","id":${req.id},"result":{"content":[{"type":"text","text":"pong"}]}}\n\n`,
        );
      }
      throw new Error(`unexpected ${req.method}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new McpHttpClient({ url: 'https://x.test/mcp' });
    await client.connect();
    const res: any = await client.callTool('ping', {});
    expect(res.content[0].text).toBe('pong');
  });

  it('throws McpError on a JSON-RPC error payload', async () => {
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      const req = JSON.parse(init.body);
      if (req.method === 'initialize') return jsonRes({ jsonrpc: '2.0', id: req.id, result: {} });
      if (req.method === 'notifications/initialized') return jsonRes({});
      return jsonRes({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: 'method not found' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new McpHttpClient({ url: 'https://x.test/mcp' });
    await client.connect();
    await expect(client.listTools()).rejects.toBeInstanceOf(McpError);
  });

  it('falls back from a legacy /sse URL to /mcp on 404', async () => {
    const seen: string[] = [];
    const fetchMock = vi.fn(async (url: string, init: any) => {
      seen.push(url);
      const req = JSON.parse(init.body);
      if (url.endsWith('/sse')) {
        return { ok: false, status: 404, headers: new Headers(), text: async (): Promise<string> => 'not found' };
      }
      if (req.method === 'initialize') return jsonRes({ jsonrpc: '2.0', id: req.id, result: { serverInfo: { name: 'legacy' } } });
      return jsonRes({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new McpHttpClient({ url: 'https://x.test/sse' });
    const info = await client.connect();
    expect(info.serverName).toBe('legacy');
    expect(client.activeUrl).toBe('https://x.test/mcp');
    expect(seen.some((u) => u.endsWith('/sse'))).toBe(true);
    expect(seen.some((u) => u.endsWith('/mcp'))).toBe(true);
  });

  it('retries a localhost URL against 127.0.0.1 on a transport error', async () => {
    const seen: string[] = [];
    const fetchMock = vi.fn(async (url: string, init: any) => {
      seen.push(url);
      if (url.includes('localhost')) throw new TypeError('Failed to fetch');
      const req = JSON.parse(init.body);
      if (req.method === 'initialize') return jsonRes({ jsonrpc: '2.0', id: req.id, result: { serverInfo: { name: 'fs' } } });
      return jsonRes({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new McpHttpClient({ url: 'http://localhost:8000/mcp' });
    const info = await client.connect();
    expect(info.serverName).toBe('fs');
    expect(client.activeUrl).toBe('http://127.0.0.1:8000/mcp');
    expect(seen.some((u) => u.includes('localhost'))).toBe(true);
    expect(seen.some((u) => u.includes('127.0.0.1'))).toBe(true);
  });

  it('gives an actionable message when a local bridge is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const client = new McpHttpClient({ url: 'http://127.0.0.1:8000/mcp' });
    await expect(client.connect()).rejects.toThrow(/local bridge/i);
  });

  it('throws McpError on non-2xx HTTP', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 500,
        headers: new Headers(),
        text: async () => 'boom',
      })),
    );
    const client = new McpHttpClient({ url: 'https://x.test/mcp' });
    await expect(client.connect()).rejects.toThrow(/HTTP 500/);
  });
});
