import { describe, it, expect } from 'vitest';

import {
  buildFollowupPrompt,
  parseFollowups,
  FOLLOWUP_COUNT,
} from '../../src/shared/llm/followups';

describe('followup prompt', () => {
  it('carries the page and the last turns, and asks for exactly four', () => {
    const prompt = buildFollowupPrompt({
      locale: 'ar',
      pageTitle: 'Zapier',
      pageUrl: 'https://zapier.com/workflows',
      pageExcerpt: 'Make your work flow',
      turns: [
        { role: 'user', content: 'ما هذا الموقع؟' },
        { role: 'assistant', content: 'منصة أتمتة.' },
      ],
    });
    expect(prompt).toContain(`exactly ${FOLLOWUP_COUNT}`);
    expect(prompt).toContain('Zapier');
    expect(prompt).toContain('https://zapier.com/workflows');
    expect(prompt).toContain('منصة أتمتة.');
    expect(prompt).toContain('Arabic');
  });

  it('keeps only the last six turns and drops tool noise', () => {
    const turns = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: `turn-${i}`,
    }));
    turns.push({ role: 'tool', content: 'tool-noise' });
    const prompt = buildFollowupPrompt({ turns });
    expect(prompt).not.toContain('turn-3');
    expect(prompt).toContain('turn-9');
    expect(prompt).not.toContain('tool-noise');
  });

  it('still works with no page and no history', () => {
    const prompt = buildFollowupPrompt({ turns: [] });
    expect(prompt).toContain('Open page: (none)');
    expect(prompt).toContain('(just opened)');
  });
});

describe('followup parsing', () => {
  it('reads the documented shape', () => {
    const parsed = parseFollowups(
      '{"suggestions":[{"label":"قارن الخطط","prompt":"قارن بين الخطط المذكورة."}]}',
    );
    expect(parsed).toEqual([{ label: 'قارن الخطط', prompt: 'قارن بين الخطط المذكورة.' }]);
  });

  it('unwraps a code fence and surrounding prose', () => {
    const parsed = parseFollowups(
      'Sure!\n```json\n{"suggestions":[{"label":"A","prompt":"do a"}]}\n```\nHope that helps.',
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].label).toBe('A');
  });

  it('accepts a bare array', () => {
    expect(parseFollowups('[{"label":"A","prompt":"a"},{"label":"B","prompt":"b"}]')).toHaveLength(2);
  });

  it('caps at four, drops duplicates and entries missing a field', () => {
    const parsed = parseFollowups(
      JSON.stringify({
        suggestions: [
          { label: 'A', prompt: 'a' },
          { label: 'a', prompt: 'duplicate by case' },
          { label: '', prompt: 'no label' },
          { label: 'B', prompt: 'b' },
          { label: 'C', prompt: 'c' },
          { label: 'D', prompt: 'd' },
          { label: 'E', prompt: 'e' },
        ],
      }),
    );
    expect(parsed.map((p) => p.label)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('trims trailing punctuation off labels', () => {
    expect(parseFollowups('[{"label":"اشرح أكتر.","prompt":"x"}]')[0].label).toBe('اشرح أكتر');
  });

  it('returns nothing for junk instead of throwing', () => {
    expect(parseFollowups('I cannot help with that')).toEqual([]);
    expect(parseFollowups('')).toEqual([]);
    expect(parseFollowups('{"suggestions": "nope"}')).toEqual([]);
  });
});
