import { describe, it, expect, vi } from 'vitest';
import { isRetryableError, retryDelayMs } from '../../src/shared/llm/retry';
import { stream } from '../../src/shared/llm/stream';
import { APICallError } from 'ai';
import { scriptedModel, textParts } from '../helpers/mock-llm';

describe('isRetryableError', () => {
  it('retries 5xx, 429, 408, 409 and network errors', () => {
    for (const s of [500, 502, 503, 429, 408, 409]) {
      expect(isRetryableError({ status: s })).toBe(true);
    }
    expect(isRetryableError(new Error('fetch failed'))).toBe(true);
  });

  it('does not retry 4xx terminal or abort', () => {
    for (const s of [400, 401, 403, 404, 422]) {
      expect(isRetryableError({ status: s })).toBe(false);
    }
    expect(isRetryableError(new DOMException('x', 'AbortError'))).toBe(false);
  });

  it('backoff doubles and caps', () => {
    expect(retryDelayMs(1)).toBe(1000);
    expect(retryDelayMs(2)).toBe(2000);
    expect(retryDelayMs(3)).toBe(4000);
    expect(retryDelayMs(10)).toBe(8000);
  });
});

const apiError = (statusCode: number, message: string) =>
  new APICallError({ message, url: 'https://x.test', requestBodyValues: {}, statusCode });

describe('stream retry', () => {
  it('retries a transient failure then succeeds', async () => {
    vi.useFakeTimers();
    try {
      const languageModel = scriptedModel([apiError(503, 'boom'), textParts('ok')]);
      const p = stream({ languageModel, messages: [{ role: 'user', content: 'hi' }] });
      await vi.runAllTimersAsync();
      const msg = await p;
      expect(msg.content[0]).toMatchObject({ type: 'text', text: 'ok' });
      expect(languageModel.doStreamCalls).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not retry a 401', async () => {
    const languageModel = scriptedModel([apiError(401, 'nope')]);
    const onError = vi.fn();
    await expect(
      stream({ languageModel, messages: [{ role: 'user', content: 'hi' }], onError }),
    ).rejects.toThrow('nope');
    expect(languageModel.doStreamCalls).toHaveLength(1);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('does not retry after tokens have been emitted', async () => {
    const languageModel = scriptedModel([
      { streamThenFail: textParts('hi').slice(0, 3), error: apiError(503, 'cut') },
    ]);
    const onToken = vi.fn();
    await expect(
      stream({ languageModel, messages: [{ role: 'user', content: 'hi' }], onToken }),
    ).rejects.toThrow('cut');
    expect(onToken).toHaveBeenCalledWith('hi');
    expect(languageModel.doStreamCalls).toHaveLength(1);
  });
});
