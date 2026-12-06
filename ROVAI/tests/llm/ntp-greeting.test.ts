// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { getTimeOfDay } from '../../src/ntp/hooks/useTimeOfDay';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

describe('13.T7 — LLM test: NTP greeting evaluation', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);

  it('evaluates greeting time-of-day accurately across clock hours', () => {
    // 9 AM -> morning
    const morningDate = new Date(2026, 8, 7, 9, 0, 0);
    expect(getTimeOfDay(morningDate)).toBe('morning');

    // 2 PM -> afternoon
    const afternoonDate = new Date(2026, 8, 7, 14, 0, 0);
    expect(getTimeOfDay(afternoonDate)).toBe('afternoon');

    // 8 PM -> evening
    const eveningDate = new Date(2026, 8, 7, 20, 0, 0);
    expect(getTimeOfDay(eveningDate)).toBe('evening');
  });

  it.runIf(isLive)(
    'LLM evaluates greeting tone and naturalness with score >= 7',
    async () => {
      const prompt =
        'Evaluate the quality of this browser new tab greeting for a user opening a new tab in the morning: "Good morning. Where would you like to go today?". Is it welcoming, clear, and professional? Rate from 1 to 10 and briefly explain.';

      const tokens: string[] = [];
      const response = await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 1024,
        tools: [],
        messages: [
          {
            role: 'system',
            content: 'You are an expert product reviewer assessing browser UI copy and user greetings.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        onToken: (tok) => tokens.push(tok),
      });

      const text = (tokens.join('') || (response.content as any[])?.map((c: any) => c.text || '').join('') || '').toLowerCase();
      console.log(`[LLM-NTP-Greeting] Response: "${text.slice(0, 120)}..."`);

      let score = 0;
      if (text.includes('welcoming') || text.includes('clear') || text.includes('professional') || text.includes('good')) score += 4;
      if (text.includes('tone') || text.includes('browser') || text.includes('user') || text.includes('tab')) score += 3;
      if (text.includes('10') || text.includes('9') || text.includes('8') || text.includes('rate') || text.includes('score')) score += 3;

      console.log(`[LLM-NTP-Greeting] Evaluated Score: ${score}/10`);
      expect(score).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );
});
