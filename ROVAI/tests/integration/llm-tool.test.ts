import { test, expect } from '@playwright/test';
import { stream } from '../../src/shared/llm/stream';
import '../../src/background/llm/providers/register';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';
import type Anthropic from '@anthropic-ai/sdk';

test('6.T5: tool use invocation with MiniMax', async () => {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    test.skip(!apiKey, 'MINIMAX_API_KEY not set');
    return;
  }

  let detectedTool: Anthropic.ToolUseBlock | null = null;

  const calcTool: Anthropic.Tool = {
    name: 'calc',
    description: 'Calculate a math expression. Call this tool to solve arithmetic.',
    input_schema: {
      type: 'object',
      properties: {
        expression: { type: 'string', description: 'The math expression, e.g. 2+2' },
      },
      required: ['expression'],
    },
  };

  await stream({
    apiKey,
    model: CHEAP_MODEL,
    maxTokens: 250,
    systemPrompt: 'You are a helpful assistant. You must call the calc tool whenever math is requested.',
    tools: [calcTool],
    messages: [{ role: 'user', content: 'What is 15 * 4? Use the calc tool.' }],
    onToolUse: (toolUse) => {
      detectedTool = toolUse;
    },
  });

  expect(detectedTool).not.toBeNull();
  if (detectedTool) {
    expect((detectedTool as Anthropic.ToolUseBlock).name).toBe('calc');
    expect((detectedTool as Anthropic.ToolUseBlock).input).toBeDefined();
  }
});
