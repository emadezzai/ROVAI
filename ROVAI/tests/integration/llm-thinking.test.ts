import { test, expect } from '@playwright/test';
import { stream } from '../../src/shared/llm/stream';
import { allowsReasoning } from '../../src/background/llm/providers/resolver';
import { reasoningThenText, scriptedModel } from '../helpers/mock-llm';

test('6.T8: thinking is streamed and requested only where the model accepts it', async () => {
  const languageModel = scriptedModel([reasoningThenText('Step 1...', 'Answer')]);
  const thinkingChunks: string[] = [];
  await stream({
    languageModel,
    enableThinking: true,
    messages: [{ role: 'user', content: 'Plan research' }],
    tools: [],
    onThinking: (chunk) => thinkingChunks.push(chunk),
  });

  expect(languageModel.doStreamCalls[0].reasoning).toBe('medium');
  expect(thinkingChunks).toContain('Step 1...');

  // MiniMax M2.x models think by default and reject an explicit setting; M3 and other providers accept it.
  expect(allowsReasoning('minimax', 'MiniMax-M3')).toBe(true);
  expect(allowsReasoning('minimax', 'MiniMax-M2.5-highspeed')).toBe(false);
  expect(allowsReasoning('anthropic', 'claude-x')).toBe(true);
});
