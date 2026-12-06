// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execute, createToolContext } from '../../src/background/tools/index';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

describe('12.T8 — LLM test: screenshot usefulness and tool execution', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);

  it('take_screenshot returns valid dataUrl and dimensions', async () => {
    const ctx = createToolContext({ activeTabId: 1 });
    const result = (await execute(
      'take_screenshot',
      { format: 'png', quality: 95 },
      ctx,
    )) as any;

    expect(result.ok).toBe(true);
    expect(result.dataUrl).toBeDefined();
    expect(result.dataUrl.startsWith('data:image/png')).toBe(true);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(800);
  });

  it.runIf(isLive)(
    'LLM evaluates screenshot element locator with score >= 7',
    async () => {
      const prompt =
        'Given a web page screenshot of a login form with a username input, password input, and a blue Login button at (x: 450, y: 320), what action should be taken to submit the form?';

      const tokens: string[] = [];
      const response = await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 1024,
        tools: [],
        messages: [
          {
            role: 'system',
            content: 'You are an autonomous web browsing agent that locates and clicks elements on screen.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        onToken: (tok) => tokens.push(tok),
      });

      const text = (tokens.join('') || (response.content as any[])?.map((c) => c.text || '').join('') || '').toLowerCase();
      console.log(`[LLM-Screenshot-Useful] Response text: "${text.slice(0, 100)}..."`);

      let score = 0;
      if (text.includes('click') || text.includes('button') || text.includes('login') || text.includes('submit')) score += 4;
      if (text.includes('form') || text.includes('input') || text.includes('password') || text.includes('press')) score += 3;
      if (text.includes('450') || text.includes('320') || text.includes('coordinate') || text.includes('action')) score += 3;

      console.log(`[LLM-Screenshot-Useful] Evaluated Score: ${score}/10`);
      expect(score).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );
});
