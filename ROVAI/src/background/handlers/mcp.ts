import { createScopedLogger } from '../../shared/logger';
import { broadcast } from '../state';
import { MSG } from '../../shared/ipc/types';
import { mcpRegistry } from '../mcp/registry';

const log = createScopedLogger('handlers/mcp');

interface McpMsg {
  type: string;
  payload?: unknown;
}

const STDIO_UNSUPPORTED =
  'stdio MCP servers require a native messaging host and cannot run in a pure MV3 extension. ' +
  'Configure the server as an HTTP or SSE endpoint instead (transport: "http").';

const DXT_UNSUPPORTED =
  'DXT (.dxt) install requires unzipping a local bundle + a native host — unsupported in MV3. ' +
  'If the extension exposes an HTTP MCP endpoint, add it as an MCP server directly.';

export async function handle(msg: McpMsg, _sender: chrome.runtime.MessageSender): Promise<unknown> {
  log.debug(`mcp ${msg.type}`, msg.payload);
  const p = (msg.payload ?? {}) as {
    command?: string;
    transport?: 'http' | 'sse' | 'stdio';
    url?: string;
    name?: string;
    headers?: Record<string, string>;
    enabled?: boolean;
    id?: string;
    tool?: string;
    args?: Record<string, unknown>;
    arguments?: Record<string, unknown>;
    serverId?: string;
  };

  switch (msg.type) {
    case MSG.ADD_STDIO_MCP_SERVER: {
      if (p.command || p.transport === 'stdio') {
        return { ok: false, error: STDIO_UNSUPPORTED };
      }
      if (!p.url || typeof p.url !== 'string') {
        return { ok: false, error: 'An MCP server URL is required' };
      }
      try {
        const server = await mcpRegistry.addServer({
          name: p.name || p.url,
          url: p.url,
          headers: p.headers,
          transport: p.transport === 'sse' ? 'sse' : 'http',
          enabled: p.enabled !== false,
        });
        broadcast('sidecar', { type: MSG.MCP_STDIO_SERVER_ADDED, payload: { server } });
        return { ok: true, server };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }

    case MSG.UPDATE_STDIO_MCP_SERVER: {
      if (!p.id) return { ok: false, error: 'server id is required' };
      const server = await mcpRegistry.updateServer(p.id, {
        name: p.name,
        url: p.url,
        headers: p.headers,
        enabled: p.enabled,
        transport: p.transport === 'sse' || p.transport === 'http' ? p.transport : undefined,
      });
      if (!server) return { ok: false, error: `Unknown MCP server: ${p.id}` };
      broadcast('sidecar', { type: MSG.MCP_STDIO_SERVER_CHANGED, payload: { server } });
      return { ok: true, server };
    }

    case MSG.REMOVE_STDIO_MCP_SERVER: {
      if (!p.id) return { ok: false, error: 'server id is required' };
      const removed = await mcpRegistry.removeServer(p.id);
      if (removed) broadcast('sidecar', { type: MSG.MCP_STDIO_SERVER_REMOVED, payload: { id: p.id } });
      return { ok: removed, id: p.id };
    }

    case MSG.GET_STDIO_MCP_SERVERS: {
      await mcpRegistry.loadPersisted();
      return { ok: true, servers: mcpRegistry.getServers() };
    }

    case MSG.GET_MCP_TOOLS: {
      await mcpRegistry.loadPersisted();
      if (p.id) {
        const server = await mcpRegistry.refresh(p.id);
        return { ok: Boolean(server), server, tools: mcpRegistry.toolDefs() };
      }
      return { ok: true, tools: mcpRegistry.toolDefs() };
    }

    case MSG.CALL_MCP_TOOL: {
      const name = p.name || p.tool;
      if (!name) return { ok: false, error: 'tool name is required' };
      return mcpRegistry.callTool(name, p.arguments ?? p.args ?? {});
    }

    case MSG.GET_INSTALLED_DXT:
      return { ok: true, dxt: [] };

    case MSG.INSTALL_DXT:
    case MSG.UNINSTALL_DXT:
      return { ok: false, error: DXT_UNSUPPORTED };

    default:
      return { ok: true, echoedType: msg.type, payload: msg.payload };
  }
}

/** Called from the SW on startup. */
export async function initMcp(): Promise<void> {
  try {
    await mcpRegistry.loadPersisted();
    broadcast('sidecar', {
      type: MSG.MCP_PERSISTED_STDIO_SERVERS_LOADED,
      payload: { servers: mcpRegistry.getServers() },
    });
  } catch (err) {
    log.warn('initMcp failed', err);
  }
}
