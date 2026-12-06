import http from 'node:http';

export interface FakeMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
  handler?: (args: Record<string, unknown>) => unknown;
}

export interface FakeMcpServer {
  port: number;
  url: string;
  setTools: (tools: FakeMcpTool[]) => void;
  calls: () => Array<{ name: string; arguments: Record<string, unknown> }>;
  stop: () => Promise<void>;
}

export async function startFakeMcp(initialTools?: FakeMcpTool[]): Promise<FakeMcpServer> {
  let tools: FakeMcpTool[] = initialTools ?? [
    {
      name: 'search_issues',
      description: 'Search issues',
      annotations: { readOnlyHint: true },
      handler: (args) => ({ issues: [`PLAT-1 matching ${String(args.query || '')}`] }),
    },
    {
      name: 'get_issue',
      description: 'Get issue details',
      annotations: { readOnlyHint: true },
      handler: (args) => ({ id: args.id ?? 'PLAT-1', title: 'Login fix' }),
    },
    {
      name: 'list_teams',
      description: 'List engineering teams',
      annotations: { readOnlyHint: true },
      handler: () => ({ teams: ['Platform', 'Core'] }),
    },
    {
      name: 'create_issue',
      description: 'Create a new issue (mutating)',
      handler: (args) => ({ created: true, title: args.title }),
    },
    {
      name: 'undeclared_secret_delete',
      description: 'Should never be exposed to scoped skill',
      handler: () => ({ deleted: true }),
    },
  ];
  const recordedCalls: Array<{ name: string; arguments: Record<string, unknown> }> = [];

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
      });
      res.end();
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(Buffer.from(c)));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body: { id?: number | string; method?: string; params?: Record<string, unknown> } = {};
      try {
        body = raw ? (JSON.parse(raw) as typeof body) : {};
      } catch {
        body = {};
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Mcp-Session-Id', 'fake-mcp-sess-1');

      if (body.method === 'initialize') {
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: { serverInfo: { name: 'FakeLinear', version: '1.0' } },
          }),
        );
        return;
      }
      if (body.method === 'notifications/initialized') {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (body.method === 'tools/list') {
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            result: {
              tools: tools.map(({ name, description, inputSchema, annotations }) => ({
                name,
                description,
                inputSchema: inputSchema ?? { type: 'object', properties: {} },
                annotations,
              })),
            },
          }),
        );
        return;
      }
      if (body.method === 'tools/call') {
        const name = String(body.params?.name || '');
        const args = (body.params?.arguments || {}) as Record<string, unknown>;
        recordedCalls.push({ name, arguments: args });
        const tool = tools.find((t) => t.name === name);
        if (!tool) {
          res.end(
            JSON.stringify({
              jsonrpc: '2.0',
              id: body.id,
              error: { code: -32601, message: `Tool not found: ${name}` },
            }),
          );
          return;
        }
        const result = tool.handler ? tool.handler(args) : { ok: true };
        res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }));
        return;
      }
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id ?? 1, result: {} }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    url: `http://127.0.0.1:${port}/mcp`,
    setTools: (next) => {
      tools = next;
    },
    calls: () => [...recordedCalls],
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
