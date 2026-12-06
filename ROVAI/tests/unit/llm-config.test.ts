import { describe, it, expect } from 'vitest';
import { MAX_TOKENS } from '../../src/shared/llm/config';
import { contextWindowFor } from '../../src/sidecar/components/ContextMeter';

describe('LLM defaults', () => {
  it('caps completions at a safe default', () => {
    expect(MAX_TOKENS).toBe(8192);
  });

  it('estimates context windows by model family and assumes a conservative size for unknown models', () => {
    expect(contextWindowFor('gemini-2.5-pro')).toBe(1_000_000);
    expect(contextWindowFor('claude-sonnet-5-5')).toBe(200_000);
    expect(contextWindowFor('MiniMax-M3')).toBe(1_000_000);
    expect(contextWindowFor('some-new-model')).toBe(128_000);
    expect(contextWindowFor('')).toBe(128_000);
  });
});
