import { test, expect } from '@playwright/test';
import { stream } from '../../src/shared/llm/stream';
import '../../src/background/llm/providers/register';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

test('6.T4: simple chat streaming with MiniMax-M2.5-highspeed', async () => {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    test.skip(!apiKey, 'MINIMAX_API_KEY not set');
    return;
  }

  const tokens: string[] = [];
  let completedMsg: any = null;

  const result = await stream({
    apiKey,
    model: CHEAP_MODEL,
    maxTokens: 200,
    messages: [{ role: 'user', content: 'Say hello in two words.' }],
    onToken: (token) => tokens.push(token),
    onComplete: (msg) => {
      completedMsg = msg;
    },
  });

  expect(tokens.length).toBeGreaterThan(0);
  expect(completedMsg).not.toBeNull();
  expect(result.content).toBeDefined();

  const text = tokens.join('');
  expect(text.trim().length).toBeGreaterThan(0);
});
