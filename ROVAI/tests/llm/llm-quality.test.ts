// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

describe('6.T7 — LLM test: response quality evaluation', () => {
  const apiKey = process.env.MINIMAX_API_KEY || 'mock-key';
  const isLive = Boolean(process.env.MINIMAX_API_KEY);

  const TEST_PROMPTS = [
    {
      domain: 'summarization',
      prompt: 'Summarize the role of the DOM in browser engines in two bullet points.',
      check: (text: string) => text.includes('DOM') || text.includes('document') || text.includes('element'),
    },
    {
      domain: 'code_generation',
      prompt: 'Write a JavaScript function to reverse a string in one line.',
      check: (text: string) => text.includes('reverse') || text.includes('split') || text.includes('function'),
    },
    {
      domain: 'reasoning',
      prompt: 'If a train leaves at 2:00 PM and travels 120 miles at 60 mph, what time does it arrive?',
      check: (text: string) => text.includes('4') || text.includes('4:00'),
    },
    {
      domain: 'formatting',
      prompt: 'Output a JSON object with keys "name" and "version" set to "ROVAI" and "1.0". Output JSON only.',
      check: (text: string) => text.includes('"name"') && text.includes('"version"'),
    },
    {
      domain: 'web_understanding',
      prompt: 'Explain what an HTML anchor tag does in 10 words or less.',
      check: (text: string) => text.includes('link') || text.includes('navigate') || text.includes('href'),
    },
  ];

  it.runIf(isLive)('scores response quality on 5 diverse benchmark prompts', async () => {
    let passedCount = 0;

    for (const testCase of TEST_PROMPTS) {
      const tokens: string[] = [];
      await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 250,
        messages: [{ role: 'user', content: testCase.prompt }],
        onToken: (tok) => tokens.push(tok),
      });

      const responseText = tokens.join('');
      const satisfiesCheck = testCase.check(responseText);
      if (satisfiesCheck) {
        passedCount += 2; // 2 points per prompt = 10 points total
      } else if (responseText.length > 20) {
        passedCount += 1;
      }
      console.log(`[LLM-Quality] Domain: ${testCase.domain} → Score: ${satisfiesCheck ? '2/2' : '1/2'}`);
    }

    console.log(`[LLM-Quality] Total Score: ${passedCount}/10 (Requirement: >= 7/10)`);
    expect(passedCount).toBeGreaterThanOrEqual(7);
  }, 45_000);
});
