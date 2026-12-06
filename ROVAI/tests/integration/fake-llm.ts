import http from 'node:http';
import type { Worker } from '@playwright/test';

export interface RecordedRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: Record<string, unknown>;
}

type ScriptedReply =
  | { kind: 'text'; text: string; delayMs?: number; whenSystem?: string }
  | { kind: 'tool_use'; name: string; input: Record<string, unknown>; delayMs?: number; whenSystem?: string }
  | { kind: 'error'; status: number; type: string; message: string; whenSystem?: string };

export interface FakeLLMServer {
  port: number;
  baseUrl: string;
  enqueueText: (text: string, opts?: { delayMs?: number; whenSystem?: string }) => void;
  enqueueToolUse: (name: string, input: Record<string, unknown>, opts?: { delayMs?: number; whenSystem?: string }) => void;
  enqueueError: (status: number, type: string, message: string, opts?: { whenSystem?: string }) => void;
  lastRequest: () => RecordedRequest | undefined;
  requests: () => RecordedRequest[];
  abortedRequests: () => number;
  stop: () => Promise<void>;
}

function writeSSE(res: http.ServerResponse, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function startFakeLLM(): Promise<FakeLLMServer> {
  const queue: ScriptedReply[] = [];
  const recorded: RecordedRequest[] = [];
  let abortedCount = 0;
  let msgSeq = 0;

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      });
      res.end();
      return;
    }

    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body: Record<string, unknown> = {};
      try {
        body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      } catch {
        body = {};
      }

      recorded.push({
        method: req.method || 'POST',
        url: req.url || '/',
        headers: req.headers,
        body,
      });

      if (!req.url?.endsWith('/v1/messages')) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { type: 'not_found', message: 'Not found' } }));
        return;
      }

      const sysStr = JSON.stringify(body.system || '');
      const matchIdx = queue.findIndex((item) => !item.whenSystem || sysStr.includes(item.whenSystem));
      const reply: ScriptedReply =
        matchIdx >= 0 ? queue.splice(matchIdx, 1)[0] : { kind: 'text', text: 'ok' };

      if (reply.kind === 'error') {
        res.writeHead(reply.status, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(
          JSON.stringify({
            type: 'error',
            error: { type: reply.type, message: reply.message },
          }),
        );
        return;
      }

      msgSeq++;
      const msgId = `msg_fake_${msgSeq}`;
      const model = typeof body.model === 'string' ? body.model : 'MiniMax-M3';

      if (body.stream !== true) {
        const content =
          reply.kind === 'text'
            ? [{ type: 'text', text: reply.text }]
            : [{ type: 'tool_use', id: `tu_fake_${msgSeq}`, name: reply.name, input: reply.input }];
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(
          JSON.stringify({
            id: msgId,
            type: 'message',
            role: 'assistant',
            content,
            model,
            stop_reason: reply.kind === 'text' ? 'end_turn' : 'tool_use',
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 5 },
          }),
        );
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });

      let clientAborted = false;
      res.on('close', () => {
        if (!res.writableEnded) {
          clientAborted = true;
          abortedCount++;
        }
      });

      const run = async () => {
        if (reply.delayMs && reply.delayMs > 0) {
          await new Promise((r) => setTimeout(r, reply.delayMs));
        }
        if (clientAborted || res.destroyed) return;

        writeSSE(res, 'message_start', {
          type: 'message_start',
          message: {
            id: msgId,
            type: 'message',
            role: 'assistant',
            content: [],
            model,
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 0 },
          },
        });

        if (reply.kind === 'text') {
          writeSSE(res, 'content_block_start', {
            type: 'content_block_start',
            index: 0,
            content_block: { type: 'text', text: '' },
          });
          if (reply.delayMs && reply.delayMs > 0) {
            const half = Math.ceil(reply.text.length / 2);
            writeSSE(res, 'content_block_delta', {
              type: 'content_block_delta',
              index: 0,
              delta: { type: 'text_delta', text: reply.text.slice(0, half) },
            });
            await new Promise((r) => setTimeout(r, reply.delayMs));
            if (clientAborted || res.destroyed) return;
            writeSSE(res, 'content_block_delta', {
              type: 'content_block_delta',
              index: 0,
              delta: { type: 'text_delta', text: reply.text.slice(half) },
            });
          } else {
            writeSSE(res, 'content_block_delta', {
              type: 'content_block_delta',
              index: 0,
              delta: { type: 'text_delta', text: reply.text },
            });
          }
          writeSSE(res, 'content_block_stop', { type: 'content_block_stop', index: 0 });
          writeSSE(res, 'message_delta', {
            type: 'message_delta',
            delta: { stop_reason: 'end_turn', stop_sequence: null },
            usage: { output_tokens: 5 },
          });
        } else {
          const toolId = `tu_fake_${msgSeq}`;
          writeSSE(res, 'content_block_start', {
            type: 'content_block_start',
            index: 0,
            content_block: { type: 'tool_use', id: toolId, name: reply.name, input: {} },
          });
          writeSSE(res, 'content_block_delta', {
            type: 'content_block_delta',
            index: 0,
            delta: { type: 'input_json_delta', partial_json: JSON.stringify(reply.input) },
          });
          writeSSE(res, 'content_block_stop', { type: 'content_block_stop', index: 0 });
          writeSSE(res, 'message_delta', {
            type: 'message_delta',
            delta: { stop_reason: 'tool_use', stop_sequence: null },
            usage: { output_tokens: 5 },
          });
        }

        writeSSE(res, 'message_stop', { type: 'message_stop' });
        res.end();
      };

      void run();
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    port: addr.port,
    baseUrl,
    enqueueText: (text, opts) =>
      queue.push({ kind: 'text', text, delayMs: opts?.delayMs, whenSystem: opts?.whenSystem }),
    enqueueToolUse: (name, input, opts) =>
      queue.push({ kind: 'tool_use', name, input, delayMs: opts?.delayMs, whenSystem: opts?.whenSystem }),
    enqueueError: (status, type, message, opts) =>
      queue.push({ kind: 'error', status, type, message, whenSystem: opts?.whenSystem }),
    lastRequest: () => recorded[recorded.length - 1],
    requests: () => [...recorded],
    abortedRequests: () => abortedCount,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      }),
  };
}

export async function setExtensionStorage(
  sw: Worker,
  area: 'local' | 'sync' | 'session',
  obj: Record<string, unknown>,
): Promise<void> {
  await sw.evaluate(
    async ({ targetArea, data }) => {
      const storage = chrome.storage[targetArea];
      if (storage) {
        await storage.set(data);
      }
    },
    { targetArea: area, data: obj },
  );
}

export async function dumpExtensionStorage(
  sw: Worker,
): Promise<{
  local: Record<string, unknown>;
  sync: Record<string, unknown>;
  session: Record<string, unknown>;
}> {
  return await sw.evaluate(async () => {
    const local = await chrome.storage.local.get(null);
    const sync = await chrome.storage.sync.get(null);
    const session = chrome.storage.session ? await chrome.storage.session.get(null) : {};
    return { local, sync, session };
  });
}
