// Minimal MCP client over the Streamable HTTP transport (spec 2025-03-26).
// Pure MV3: no subprocess, no native host — HTTP(S) endpoints only.
// One endpoint URL; requests are JSON-RPC 2.0 POSTs; a response is either
// `application/json` (single message) or `text/event-stream` (SSE, terminated
// by the JSON-RPC response for the request that opened it).

export interface McpToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: McpToolAnnotations;
}

export interface McpClientOptions {
  url: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

const PROTOCOL_VERSION = '2025-03-26';

export class McpError extends Error {
  code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.name = 'McpError';
    this.code = code;
  }
}

export class McpHttpClient {
  private url: string;
  private headers: Record<string, string>;
  private timeoutMs: number;
  private sessionId: string | null = null;
  private nextId = 1;
  private initialized = false;

  constructor(opts: McpClientOptions) {
    this.url = opts.url;
    this.headers = opts.headers ?? {};
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  private baseHeaders(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...this.headers,
    };
    if (this.sessionId) h['Mcp-Session-Id'] = this.sessionId;
    return h;
  }

  /** Send one JSON-RPC request and resolve its result (follows an SSE body if returned). */
  private async rpc(method: string, params?: unknown): Promise<unknown> {
    const id = this.nextId++;
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await fetch(this.url, {
        method: 'POST',
        headers: this.baseHeaders(),
        body,
        signal: ctrl.signal,
        credentials: 'omit',
      });
    } catch (err) {
      clearTimeout(timer);
      const aborted = ctrl.signal.aborted;
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(this.url);
      let hint = '';
      if (aborted) {
        hint = ` — no response within ${this.timeoutMs}ms`;
      } else if (isLocal) {
        hint =
          ' — could not reach the local bridge. Check it is running at this exact URL, ' +
          'listening on 0.0.0.0/127.0.0.1 (not only ::1), and speaking Streamable HTTP.';
      } else {
        hint = ' — could not reach the server (DNS, offline, or blocked by the network).';
      }
      throw new McpError(`transport error calling ${method}${hint} [${String(err)}]`);
    }
    clearTimeout(timer);

    const sid = res.headers.get('Mcp-Session-Id');
    if (sid) this.sessionId = sid;

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new McpError(`HTTP ${res.status} calling ${method}: ${text.slice(0, 300)}`, res.status);
    }

    const ctype = res.headers.get('Content-Type') || '';
    let message: JsonRpcResponse | undefined;

    if (ctype.includes('text/event-stream')) {
      message = await readSseForId(res, id);
    } else {
      const json = (await res.json()) as JsonRpcResponse | JsonRpcResponse[];
      message = Array.isArray(json) ? json.find((m) => m.id === id) : json;
    }

    if (!message) throw new McpError(`no JSON-RPC response for ${method}`);
    if (message.error) throw new McpError(message.error.message, message.error.code);
    return message.result;
  }

  /** Notifications carry no id and expect no response. */
  private async notify(method: string, params?: unknown): Promise<void> {
    try {
      await fetch(this.url, {
        method: 'POST',
        headers: this.baseHeaders(),
        body: JSON.stringify({ jsonrpc: '2.0', method, params }),
        credentials: 'omit',
      });
    } catch {
      // notifications are best-effort
    }
  }

  async connect(): Promise<{ serverName?: string; version?: string }> {
    const initParams = {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'ROVAI', version: '0.1' },
    };

    const tryInit = async () =>
      (await this.rpc('initialize', initParams)) as { serverInfo?: { name?: string; version?: string } };

    const resetSession = () => {
      this.sessionId = null;
      this.nextId = 1;
    };

    let result: { serverInfo?: { name?: string; version?: string } };
    try {
      result = await tryInit();
    } catch (err) {
      const code = err instanceof McpError ? err.code : undefined;
      // 1) legacy `/sse` URLs usually also serve Streamable HTTP at `/mcp`.
      if (/\/sse\/?$/.test(this.url) && (code === undefined || [400, 404, 405].includes(code))) {
        this.url = this.url.replace(/\/sse\/?$/, '/mcp');
        resetSession();
        result = await tryInit();
      // 2) `localhost` can resolve to IPv6 ::1 while the bridge listens on IPv4.
      } else if (code === undefined && /^(https?:\/\/)localhost(:|\/|$)/i.test(this.url)) {
        this.url = this.url.replace(/^(https?:\/\/)localhost/i, '$1127.0.0.1');
        resetSession();
        result = await tryInit();
      } else {
        throw err;
      }
    }
    await this.notify('notifications/initialized');
    this.initialized = true;
    return { serverName: result?.serverInfo?.name, version: result?.serverInfo?.version };
  }

  /** The URL actually in use (may differ from the configured one after a fallback). */
  get activeUrl(): string {
    return this.url;
  }

  async listTools(): Promise<McpToolDef[]> {
    if (!this.initialized) await this.connect();
    const out: McpToolDef[] = [];
    let cursor: string | undefined;
    do {
      const page = (await this.rpc('tools/list', cursor ? { cursor } : {})) as {
        tools?: McpToolDef[];
        nextCursor?: string;
      };
      out.push(...(page?.tools ?? []));
      cursor = page?.nextCursor;
    } while (cursor && out.length < 500);
    return out;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.initialized) await this.connect();
    return this.rpc('tools/call', { name, arguments: args ?? {} });
  }

  async close(): Promise<void> {
    if (!this.sessionId) return;
    try {
      await fetch(this.url, { method: 'DELETE', headers: this.baseHeaders(), credentials: 'omit' });
    } catch {
      /* ignore */
    }
    this.sessionId = null;
    this.initialized = false;
  }
}

/** Read an SSE response body until the JSON-RPC message with `id` arrives. */
async function readSseForId(res: Response, id: number | string): Promise<JsonRpcResponse | undefined> {
  if (!res.body) {
    const text = await res.text();
    return parseSseChunk(text).find((m) => m.id === id);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const evt of events) {
      const msgs = parseSseChunk(evt);
      const hit = msgs.find((m) => m.id === id);
      if (hit) {
        reader.cancel().catch(() => {});
        return hit;
      }
    }
  }
  return parseSseChunk(buffer).find((m) => m.id === id);
}

function parseSseChunk(chunk: string): JsonRpcResponse[] {
  const out: JsonRpcResponse[] = [];
  for (const line of chunk.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') continue;
    try {
      out.push(JSON.parse(data) as JsonRpcResponse);
    } catch {
      /* skip non-JSON keep-alives */
    }
  }
  return out;
}
