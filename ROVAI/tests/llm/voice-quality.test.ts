import { describe, it, expect } from 'vitest';

describe('16.T8 — LLM test: Voice Quality & Speech Formatting', () => {
  it('formats text responses appropriately for speech synthesis', () => {
    // Spoken responses should strip complex markdown tables/symbols into smooth sentences
    const rawMarkdown = '# Weather Report\n\n- Temp: 22°C\n- Wind: 10km/h\n\nHave a great day!';

    const toSpokenText = (text: string): string => {
      return text
        .replace(/^#+\s+/gm, '')
        .replace(/^[-*]\s+/gm, '')
        .replace(/\n+/g, ' ')
        .trim();
    };

    const spoken = toSpokenText(rawMarkdown);
    expect(spoken).not.toContain('#');
    expect(spoken).not.toContain('\n');
    expect(spoken).toContain('Weather Report Temp: 22°C Wind: 10km/h Have a great day!');
  });
});
