// MCP server registry — holds configured HTTP/SSE MCP servers, their discovered
// tools, and persists the configs to chrome.storage.local. Tools are federated
// into the agent loop as `mcp__<slug>__<tool>` and dispatched back here.

import { McpHttpClient, type McpToolDef } from './client';
import type { ToolDefinition } from '../../shared/llm/tools';
import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('mcp/registry');
const STORAGE_KEY = 'mcp.servers';

export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  headers?: Record<string, string>;
  transport: 'http' | 'sse';
  enabled: boolean;
}

export interface McpServerState extends McpServerConfig {
  slug: string;
  connected: boolean;
  lastError?: string;
  tools: McpToolDef[];
}

interface Entry {
  config: McpServerConfig;
  slug: string;
  client: McpHttpClient | null;
  tools: McpToolDef[];
  connected: boolean;
  lastError?: string;
}

function slugify(name: string, taken: Set<string>): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'server';
  let slug = base;
  let n = 2;
  while (taken.has(slug)) slug = `${base}_${n++}`;
  return slug;
}

export class McpRegistry {
  private entries = new Map<string, Entry>();
  private loaded = false;

  private persist(): Promise<void> {
    const configs = Array.from(this.entries.values()).map((e) => e.config);
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return Promise.resolve();
    return chrome.storage.local.set({ [STORAGE_KEY]: configs });
  }

  /** Restore configs from storage and (best-effort) reconnect enabled servers. */
  async loadPersisted(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    let configs: McpServerConfig[] = [];
    try {
      const res = (await chrome.storage.local.get(STORAGE_KEY)) as Record<string, unknown>;
      configs = (res[STORAGE_KEY] as McpServerConfig[]) ?? [];
    } catch {
      configs = [];
    }
    const taken = new Set<string>();
    for (const config of configs) {
      const slug = slugify(config.name, taken);
      taken.add(slug);
      this.entries.set(config.id, { config, slug, client: null, tools: [], connected: false });
      if (config.enabled) {
        this.connectEntry(config.id).catch((err) => log.warn(`reconnect ${config.name} failed`, err));
      }
    }
  }

  private takenSlugs(exceptId?: string): Set<string> {
    const s = new Set<string>();
    for (const [id, e] of this.entries) if (id !== exceptId) s.add(e.slug);
    return s;
  }

  private async connectEntry(id: string): Promise<Entry> {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`unknown MCP server: ${id}`);
    const client = new McpHttpClient({ url: entry.config.url, headers: entry.config.headers });
    try {
      await client.connect();
      const tools = await client.listTools();
      entry.client = client;
      entry.tools = tools;
      entry.connected = true;
      entry.lastError = undefined;
      log.info(`connected ${entry.config.name}: ${tools.length} tools`);
    } catch (err) {
      entry.client = null;
      entry.connected = false;
      entry.lastError = err instanceof Error ? err.message : String(err);
      log.warn(`connect ${entry.config.name} failed: ${entry.lastError}`);
    }
    return entry;
  }

  async addServer(input: {
    name: string;
    url: string;
    headers?: Record<string, string>;
    transport?: 'http' | 'sse';
    enabled?: boolean;
  }): Promise<McpServerState> {
    await this.loadPersisted();
    const id = `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const config: McpServerConfig = {
      id,
      name: input.name.trim() || 'MCP Server',
      url: input.url.trim(),
      headers: input.headers,
      transport: input.transport ?? 'http',
      enabled: input.enabled ?? true,
    };
    const slug = slugify(config.name, this.takenSlugs());
    this.entries.set(id, { config, slug, client: null, tools: [], connected: false });
    if (config.enabled) await this.connectEntry(id);
    await this.persist();
    return this.stateOf(id)!;
  }

  async updateServer(id: string, patch: Partial<Omit<McpServerConfig, 'id'>>): Promise<McpServerState | null> {
    await this.loadPersisted();
    const entry = this.entries.get(id);
    if (!entry) return null;
    Object.assign(entry.config, patch);
    if (patch.name) entry.slug = slugify(entry.config.name, this.takenSlugs(id));
    if (entry.client) await entry.client.close();
    entry.client = null;
    entry.connected = false;
    entry.tools = [];
    if (entry.config.enabled) await this.connectEntry(id);
    await this.persist();
    return this.stateOf(id);
  }

  async removeServer(id: string): Promise<boolean> {
    await this.loadPersisted();
    const entry = this.entries.get(id);
    if (!entry) return false;
    if (entry.client) await entry.client.close();
    this.entries.delete(id);
    await this.persist();
    return true;
  }

  async refresh(id: string): Promise<McpServerState | null> {
    await this.loadPersisted();
    if (!this.entries.has(id)) return null;
    await this.connectEntry(id);
    return this.stateOf(id);
  }

  private stateOf(id: string): McpServerState | null {
    const e = this.entries.get(id);
    if (!e) return null;
    return {
      ...e.config,
      slug: e.slug,
      connected: e.connected,
      lastError: e.lastError,
      tools: e.tools,
    };
  }

  getServers(): McpServerState[] {
    return Array.from(this.entries.keys()).map((id) => this.stateOf(id)!).filter(Boolean);
  }

  /** Anthropic-shaped tool defs for every connected, enabled server. */
  toolDefs(): ToolDefinition[] {
    const defs: ToolDefinition[] = [];
    for (const e of this.entries.values()) {
      if (!e.config.enabled || !e.connected) continue;
      for (const t of e.tools) {
        defs.push({
          name: `mcp__${e.slug}__${t.name}`,
          description: t.description || `MCP tool ${t.name} from ${e.config.name}`,
          input_schema: (t.inputSchema as ToolDefinition['input_schema']) ?? { type: 'object', properties: {} },
        });
      }
    }
    return defs;
  }

  hasTool(namespacedName: string): boolean {
    return this.resolve(namespacedName) !== null;
  }

  toolMeta(namespacedName: string): McpToolDef | null {
    const hit = this.resolve(namespacedName);
    if (!hit) return null;
    return hit.entry.tools.find((t) => t.name === hit.toolName) ?? null;
  }

  serverSlug(serverIdOrSlug: string): string | null {
    for (const e of this.entries.values()) {
      if (e.config.id === serverIdOrSlug || e.slug === serverIdOrSlug) return e.slug;
    }
    return null;
  }

  private resolve(namespacedName: string): { entry: Entry; toolName: string } | null {
    const m = /^mcp__([a-z0-9_]+)__(.+)$/.exec(namespacedName);
    if (!m) return null;
    const [, slug, toolName] = m;
    for (const entry of this.entries.values()) {
      if (entry.slug === slug) return { entry, toolName };
    }
    return null;
  }

  async callTool(namespacedName: string, args: Record<string, unknown>): Promise<unknown> {
    await this.loadPersisted();
    const hit = this.resolve(namespacedName);
    if (!hit) return { ok: false, error: `Unknown MCP tool: ${namespacedName}` };
    const { entry, toolName } = hit;
    if (!entry.config.enabled) return { ok: false, error: `MCP server "${entry.config.name}" is disabled` };
    if (!entry.client) {
      await this.connectEntry(entry.config.id);
      if (!entry.client) return { ok: false, error: entry.lastError || 'MCP server not connected' };
    }
    try {
      const result = await entry.client.callTool(toolName, args);
      return { ok: true, tool: namespacedName, result };
    } catch (err) {
      return { ok: false, tool: namespacedName, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** test-only */
  _reset(): void {
    this.entries.clear();
    this.loaded = false;
  }
}

export const mcpRegistry = new McpRegistry();
