import { describe, it, expect } from 'vitest';
import { perplexifySystemPrompt } from '../../src/background/tools/perplexify-page';

describe('perplexify_page', () => {
  it('builds a register-specific system prompt', () => {
    const p = perplexifySystemPrompt('simple');
    expect(p).toContain('JSON array');
    expect(p).toContain('simple, clear English');
    expect(p).not.toContain('RTL');
  });

  it('egyptian register adds RTL instruction', () => {
    const p = perplexifySystemPrompt('egyptian');
    expect(p).toContain('عامية مصرية');
    expect(p).toContain('RTL');
  });
});
