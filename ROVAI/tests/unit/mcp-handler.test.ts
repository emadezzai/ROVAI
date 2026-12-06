import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const connect = vi.fn();
const listTools = vi.fn();
const callTool = vi.fn();
const close = vi.fn();
vi.mock('../../src/background/mcp/client', () => ({
  McpHttpClient: vi.fn().mockImplementation(() => ({ connect, listTools, callTool, close })),
  McpError: class McpError extends Error {},
}));
vi.mock('../../src/background/state', () => ({ broadcast: vi.fn() }));

import { handle } from '../../src/background/handlers/mcp';
import { mcpRegistry } from '../../src/background/mcp/registry';
import { MSG } from '../../src/shared/ipc/types';

const sender = {} as chrome.runtime.MessageSender;

describe('mcp handler', () => {
  beforeEach(() => {
    connect.mockResolvedValue({ serverName: 'demo' });
    listTools.mockResolvedValue([{ name: 'echo', inputSchema: { type: 'object' } }]);
    callTool.mockResolvedValue({ content: [{ type: 'text', text: 'pong' }] });
    close.mockResolvedValue(undefined);
    let store: Record<string, unknown> = {};
    (globalThis as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (k: string) => ({ [k]: store[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => {
            store = { ...store, ...o };
          }),
        },
      },
    };
    mcpRegistry._reset();
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as any).chrome;
  });

  it('adds an HTTP server and lists it back', async () => {
    const add: any = await handle({ type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'Demo', url: 'https://d.test/mcp' } }, sender);
    expect(add.ok).toBe(true);
    expect(add.server.connected).toBe(true);

    const list: any = await handle({ type: MSG.GET_STDIO_MCP_SERVERS }, sender);
    expect(list.servers).toHaveLength(1);
    expect(list.servers[0].name).toBe('Demo');
  });

  it('rejects a stdio server config', async () => {
    const res: any = await handle(
      { type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'x', command: 'node', args: ['server.js'] } },
      sender,
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/native messaging host/i);
  });

  it('requires a url', async () => {
    const res: any = await handle({ type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'x' } }, sender);
    expect(res.ok).toBe(false);
  });

  it('GET_MCP_TOOLS returns namespaced defs', async () => {
    await handle({ type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'Demo', url: 'https://d.test/mcp' } }, sender);
    const res: any = await handle({ type: MSG.GET_MCP_TOOLS }, sender);
    expect(res.tools.map((t: any) => t.name)).toEqual(['mcp__demo__echo']);
  });

  it('CALL_MCP_TOOL forwards to the server', async () => {
    await handle({ type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'Demo', url: 'https://d.test/mcp' } }, sender);
    const res: any = await handle({ type: MSG.CALL_MCP_TOOL, payload: { name: 'mcp__demo__echo', arguments: { a: 1 } } }, sender);
    expect(res.ok).toBe(true);
    expect(callTool).toHaveBeenCalledWith('echo', { a: 1 });
  });

  it('removes a server', async () => {
    const add: any = await handle({ type: MSG.ADD_STDIO_MCP_SERVER, payload: { name: 'Demo', url: 'https://d.test/mcp' } }, sender);
    const res: any = await handle({ type: MSG.REMOVE_STDIO_MCP_SERVER, payload: { id: add.server.id } }, sender);
    expect(res.ok).toBe(true);
    const list: any = await handle({ type: MSG.GET_STDIO_MCP_SERVERS }, sender);
    expect(list.servers).toEqual([]);
  });

  it('reports DXT install as unsupported', async () => {
    const res: any = await handle({ type: MSG.INSTALL_DXT, payload: { path: '/x.dxt' } }, sender);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/unsupported in MV3/i);
    const installed: any = await handle({ type: MSG.GET_INSTALLED_DXT }, sender);
    expect(installed).toEqual({ ok: true, dxt: [] });
  });
});
