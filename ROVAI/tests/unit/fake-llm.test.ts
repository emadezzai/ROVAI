// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest';
import { stream } from '../../src/shared/llm/stream';
import '../../src/background/llm/providers/register';
import { startFakeLLM, type FakeLLMServer } from '../integration/fake-llm';

describe('Fake LLM SSE Server', () => {
  let server: FakeLLMServer | null = null;

  afterEach(async () => {
    if (server) {
      await server.stop();
      server = null;
    }
  });

  it('streams scripted text round-trip through SDK stream()', async () => {
    server = await startFakeLLM();
    server.enqueueText('hello');

    const tokens: string[] = [];
    const msg = await stream({
      apiKey: 'sk-fake-test-123456',
      baseURL: server.baseUrl,
      messages: [{ role: 'user', content: 'hi' }],
      tools: [],
      onToken: (t) => tokens.push(t),
    });

    expect(tokens.join('')).toBe('hello');
    expect(msg.content[0]).toEqual({ type: 'text', text: 'hello' });
    expect(server.lastRequest()?.headers['x-api-key']).toBe('sk-fake-test-123456');
  });

  it('streams scripted tool_use block', async () => {
    server = await startFakeLLM();
    server.enqueueToolUse('browser_read', { frameIndex: 0 });

    const tools: string[] = [];
    const msg = await stream({
      apiKey: 'sk-fake-test-123456',
      baseURL: server.baseUrl,
      messages: [{ role: 'user', content: 'read' }],
      onToolUse: (tu) => tools.push(tu.name),
    });

    expect(tools).toEqual(['browser_read']);
    expect(msg.stop_reason).toBe('tool_use');
  });
});
