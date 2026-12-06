import { MockLanguageModelV4, convertArrayToReadableStream } from 'ai/test';

type Part = Record<string, unknown>;

const usage = {
  inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 2, text: 2, reasoning: 0 },
};

export function textParts(text: string, finish: 'stop' | 'length' = 'stop'): Part[] {
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: text },
    { type: 'text-end', id: 't1' },
    { type: 'finish', finishReason: { unified: finish, raw: finish }, usage },
  ];
}

export function toolCallParts(toolCallId: string, toolName: string, input: unknown): Part[] {
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'tool-call', toolCallId, toolName, input: JSON.stringify(input) },
    { type: 'finish', finishReason: { unified: 'tool-calls', raw: 'tool_use' }, usage },
  ];
}

export function reasoningThenText(thinking: string, text: string): Part[] {
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'reasoning-start', id: 'r1' },
    { type: 'reasoning-delta', id: 'r1', delta: thinking },
    { type: 'reasoning-end', id: 'r1', providerMetadata: { anthropic: { signature: 'sig-1' } } },
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: text },
    { type: 'text-end', id: 't1' },
    { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage },
  ];
}

/** A model whose successive calls play the scripted behaviours: parts to stream, or an Error to throw. */
export function scriptedModel(script: Array<Part[] | Error | { streamThenFail: Part[]; error: Error }>) {
  const queue = [...script];
  return new MockLanguageModelV4({
    doStream: async () => {
      const next = queue.shift() ?? textParts('');
      if (next instanceof Error) throw next;
      if (!Array.isArray(next)) {
        const parts = [...next.streamThenFail];
        const stream = new ReadableStream({
          // Pull-based so the consumer reads every part before the failure arrives.
          pull(controller) {
            const part = parts.shift();
            if (part) controller.enqueue(part);
            else controller.error(next.error);
          },
        });
        return { stream } as never;
      }
      return { stream: convertArrayToReadableStream(next) } as never;
    },
  });
}
