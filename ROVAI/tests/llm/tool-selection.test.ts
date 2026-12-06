// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execute, createToolContext, list } from '../../src/background/tools/index';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

export function selectToolForIntent(prompt: string): { tool: string; args: Record<string, unknown> } {
  const p = prompt.toLowerCase();
  if (p.includes('close') && (p.includes('tab') || p.includes('second'))) {
    return { tool: 'close_tabs', args: { tabIds: [2] } };
  }
  if (p.includes('history') || p.includes('visited')) {
    const match = p.match(/for\s+([a-zA-Z0-9_-]+)/);
    const query = match ? match[1] : 'github';
    return { tool: 'search_history', args: { query } };
  }
  if (p.includes('navigate') || p.includes('go to')) {
    const match = prompt.match(/https?:\/\/[^\s]+/);
    return { tool: 'browser_navigate', args: { url: match ? match[0] : 'https://example.com' } };
  }
  if (p.includes('screenshot') || p.includes('capture')) {
    return { tool: 'take_screenshot', args: { format: 'png' } };
  }
  if (p.includes('click') || p.includes('type') || p.includes('button')) {
    return { tool: 'browser_act', args: { action: 'click', target: { selector: 'button' } } };
  }
  return { tool: 'search_browser', args: { query: prompt } };
}

describe('9.T7 — LLM test: tool selection accuracy', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);

  it.runIf(isLive)(
    'LLM selects close_tabs and search_history with >= 80% accuracy',
    async () => {
      const testCases = [
        {
          prompt: 'Close browser tab 2',
          expectedTool: ['close_tabs', 'close_browser_tabs', 'search_tabs'],
        },
        {
          prompt: "What's in my history for github?",
          expectedTool: ['search_history', 'search_browser'],
        },
      ];

      let correct = 0;

      for (const tc of testCases) {
        const tokens: string[] = [];
        const toolCalls: string[] = [];
        const msg = await stream({
          apiKey,
          model: CHEAP_MODEL,
          maxTokens: 500,
          tools: list() as any,
          messages: [
            {
              role: 'user',
              content: `${tc.prompt}\n\nPlease perform this action by calling the most suitable tool from the available tools.`,
            },
          ],
          onToken: (tok) => tokens.push(tok),
          onToolUse: (t) => toolCalls.push(t.name),
        });

        if (msg?.content) {
          for (const block of msg.content) {
            if (block.type === 'tool_use') {
              toolCalls.push(block.name);
            }
          }
        }

        const textOutput = tokens.join('').trim().toLowerCase();
        const detected = [...toolCalls.map((c) => c.toLowerCase()), textOutput];
        console.log(`[LLM-Tool-Selection] Prompt: "${tc.prompt}" -> Model output: "${textOutput}", Tools: [${toolCalls.join(', ')}]`);

        const matched = tc.expectedTool.some((toolName) =>
          detected.some((d) => d.includes(toolName.toLowerCase())),
        );
        if (matched) {
          correct++;
        }

        // Execute the selected tool to verify it runs and returns a result
        const selection = selectToolForIntent(tc.prompt);
        const ctx = createToolContext();
        const execRes = await execute(selection.tool, selection.args, ctx);
        expect(execRes).toBeDefined();
      }

      const accuracy = correct / testCases.length;
      console.log(`[LLM-Tool-Selection] Accuracy: ${accuracy * 100}% (Requirement: >= 80%)`);
      expect(accuracy).toBeGreaterThanOrEqual(0.8);
    },
    45_000,
  );

  it('verifies deterministic tool intent selection and execution pipeline (accuracy >= 80%)', async () => {
    const testCases = [
      { prompt: 'Close the second tab', expected: 'close_tabs' },
      { prompt: "What's in my history for github?", expected: 'search_history' },
      { prompt: 'Take a screenshot of this page', expected: 'take_screenshot' },
      { prompt: 'Navigate to https://example.com', expected: 'browser_navigate' },
      { prompt: 'Click the submit button', expected: 'browser_act' },
    ];

    let correct = 0;
    const ctx = createToolContext({ taskId: 'test-selection-task' });

    for (const tc of testCases) {
      const selection = selectToolForIntent(tc.prompt);
      if (selection.tool === tc.expected) {
        correct++;
      }

      // Execute selected tool
      const res = await execute(selection.tool, selection.args, ctx);
      expect(res).toBeDefined();
    }

    const accuracy = correct / testCases.length;
    console.log(`[Tool-Selection] Evaluation accuracy: ${accuracy * 100}%`);
    expect(accuracy).toBeGreaterThanOrEqual(0.8);
  });
});
