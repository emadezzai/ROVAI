import { test, expect } from '@playwright/test';
import { stream } from '../../src/shared/llm/stream';
import '../../src/background/llm/providers/register';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

test('6.T6: stream cancellation via AbortSignal', async () => {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    test.skip(!apiKey, 'MINIMAX_API_KEY not set');
    return;
  }

  const controller = new AbortController();

  // Abort after 200ms
  setTimeout(() => {
    controller.abort();
  }, 200);

  let errorThrown: any = null;
  try {
    await stream({
      apiKey,
      model: CHEAP_MODEL,
      maxTokens: 500,
      messages: [{ role: 'user', content: 'Write a comprehensive history of computing from antiquity to present.' }],
      signal: controller.signal,
    });
  } catch (err: any) {
    errorThrown = err;
  }

  expect(errorThrown).not.toBeNull();
  const isAbort =
    errorThrown.name === 'APIUserAbortError' ||
    errorThrown.name === 'AbortError' ||
    String(errorThrown).toLowerCase().includes('abort');
  expect(isAbort).toBe(true);
});
