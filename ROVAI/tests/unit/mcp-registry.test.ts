import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock the transport client so the registry is tested in isolation.
const connect = vi.fn();
const listTools = vi.fn();
const callTool = vi.fn();
const close = vi.fn();
vi.mock('../../src/background/mcp/client', () => ({
  McpHttpClient: vi.fn().mockImplementation(() => ({ connect, listTools, callTool, close })),
  McpError: class McpError extends Error {},
}));

import { McpRegistry } from '../../src/background/mcp/registry';

function fakeStorage() {
  let store: Record<string, unknown> = {};
  return {
    local: {
      get: vi.fn(async (key: string) => ({ [key]: store[key] })),
      set: vi.fn(async (obj: Record<string, unknown>) => {
        store = { ...store, ...obj };
      }),
      _dump: () => store,
    },
  };
}

describe('McpRegistry', () => {
  let reg: McpRegistry;

  beforeEach(() => {
    connect.mockResolvedValue({ serverName: 'demo' });
    listTools.mockResolvedValue([{ name: 'echo', description: 'echo', inputSchema: { type: 'object' } }]);
    callTool.mockResolvedValue({ content: [{ type: 'text', text: 'ok' }] });
    close.mockResolvedValue(undefined);
    (globalThis as any).chrome = { storage: fakeStorage() };
    reg = new McpRegistry();
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as any).chrome;
  });

  it('adds a server, connects, discovers tools, and persists', async () => {
    const state = await reg.addServer({ name: 'Demo Server', url: 'https://d.test/mcp' });
    expect(state.connected).toBe(true);
    expect(state.slug).toBe('demo_server');
    expect(state.tools).toHaveLength(1);

    const persisted = (chrome.storage.local as any)._dump()['mcp.servers'];
    expect(persisted).toHaveLength(1);
    expect(persisted[0].url).toBe('https://d.test/mcp');
  });

  it('exposes namespaced tool defs only for connected+enabled servers', async () => {
    await reg.addServer({ name: 'Demo', url: 'https://d.test/mcp' });
    const defs = reg.toolDefs();
    expect(defs.map((d) => d.name)).toEqual(['mcp__demo__echo']);
    expect(defs[0].input_schema).toEqual({ type: 'object' });

    // disable → no defs
    const [srv] = reg.getServers();
    await reg.updateServer(srv.id, { enabled: false });
    expect(reg.toolDefs()).toEqual([]);
  });

  it('routes callTool by slug to the owning client', async () => {
    await reg.addServer({ name: 'Demo', url: 'https://d.test/mcp' });
    const res: any = await reg.callTool('mcp__demo__echo', { text: 'hi' });
    expect(res.ok).toBe(true);
    expect(callTool).toHaveBeenCalledWith('echo', { text: 'hi' });
  });

  it('returns an error for an unknown MCP tool', async () => {
    const res: any = await reg.callTool('mcp__nope__x', {});
    expect(res.ok).toBe(false);
  });

  it('removeServer closes the client and drops it from storage', async () => {
    const s = await reg.addServer({ name: 'Demo', url: 'https://d.test/mcp' });
    await reg.removeServer(s.id);
    expect(close).toHaveBeenCalled();
    expect(reg.getServers()).toEqual([]);
    expect((chrome.storage.local as any)._dump()['mcp.servers']).toEqual([]);
  });

  it('loadPersisted restores configs and reconnects enabled ones', async () => {
    await reg.addServer({ name: 'Demo', url: 'https://d.test/mcp' });
    connect.mockClear();
    listTools.mockClear();

    const reg2 = new McpRegistry();
    await reg2.loadPersisted();
    expect(reg2.getServers()).toHaveLength(1);
    // reconnect kicked off for the enabled server
    await new Promise((r) => setTimeout(r, 0));
    expect(connect).toHaveBeenCalled();
  });
});
