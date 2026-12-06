import { describe, it, expect } from 'vitest';
import { judgeLLM, judgeBatch } from '../helpers/llm-judge';

describe('22.T1 — Test: LLM judge works', () => {
  it('evaluates single input against criteria and returns structured score & reasoning', async () => {
    const result = await judgeLLM('Hello there, how can I help you today?', 'Is this greeting polite and helpful?', 'greeting');
    expect(result).toBeDefined();
    expect(typeof result.score).toBe('number');
    expect(result.score).toBeGreaterThanOrEqual(1);
    expect(result.score).toBeLessThanOrEqual(10);
    expect(typeof result.reasoning).toBe('string');
    expect(result.reasoning.length).toBeGreaterThan(0);
  });

  it('evaluates batch of items using judgeBatch', async () => {
    const batch = [
      { input: 'Good morning!', criteria: 'Friendly greeting' },
      { input: 'Error 404 page not found', criteria: 'Error messaging' },
    ];
    const results = await judgeBatch(batch);
    expect(results.length).toBe(2);
    expect(results[0].score).toBeGreaterThanOrEqual(1);
    expect(results[1].score).toBeGreaterThanOrEqual(1);
  });
});
