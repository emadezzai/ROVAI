// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';
import { buildPrompt } from '../../src/inline/actions';

describe('7.T6 — LLM test: action quality evaluation', () => {
  const apiKey = process.env.MINIMAX_API_KEY || 'mock-key';
  const isLive = Boolean(process.env.MINIMAX_API_KEY);

  const sampleText = 'The mitochondria is the powerhouse of the cell';

  it.runIf(isLive)(
    'evaluates inline action prompt quality and verifies concise, useful response (score >= 7)',
    async () => {
      const prompt = buildPrompt('summarize', sampleText);
      expect(prompt).toBe(`Summarize this:\n\n${sampleText}`);

      const tokens: string[] = [];
      await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 200,
        messages: [
          {
            role: 'user',
            content: `${prompt}\n\nPlease output a direct, ultra-concise summary in 1-2 short sentences.`,
          },
        ],
        onToken: (tok) => tokens.push(tok),
      });

      const responseText = tokens.join('').trim();
      console.log(`[LLM-Inline-Quality] Model Response: "${responseText}"`);

      // Rubric scoring (out of 10):
      let score = 0;

      // 1. Relevance & Subject coverage (up to 4 points)
      const lower = responseText.toLowerCase();
      if (lower.includes('mitochondria') || lower.includes('powerhouse') || lower.includes('energy') || lower.includes('cell')) {
        score += 4;
      } else {
        score += 1;
      }

      // 2. Conciseness (up to 3 points)
      // A good summary is concise (between 5 and 60 words)
      const wordCount = responseText.split(/\s+/).filter(Boolean).length;
      if (wordCount >= 3 && wordCount <= 60) {
        score += 3;
      } else if (wordCount > 60 && wordCount <= 100) {
        score += 2;
      } else {
        score += 1;
      }

      // 3. Clarity & Quality (up to 3 points)
      if (responseText.length >= 15 && !responseText.startsWith('Error')) {
        score += 3;
      }

      console.log(`[LLM-Inline-Quality] Evaluated Score: ${score}/10 (Requirement: >= 7/10)`);
      expect(score).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );

  it('runs prompt structure validation when offline', () => {
    const prompt = buildPrompt('summarize', sampleText);
    expect(prompt).toContain('Summarize this:');
    expect(prompt).toContain(sampleText);

    const explain = buildPrompt('explain', sampleText);
    expect(explain).toContain('Explain this:');

    const rewrite = buildPrompt('rewrite', sampleText);
    expect(rewrite).toContain('Rewrite this to be clearer:');

    const ask = buildPrompt('ask', sampleText);
    expect(ask).toContain('Tell me more about:');
  });
});
