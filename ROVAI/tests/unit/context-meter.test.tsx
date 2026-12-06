import { describe, it, expect } from 'vitest';
import { estimateTokens, contextWindowFor } from '../../src/sidecar/components/ContextMeter';

describe('context meter', () => {
  it('estimates ~4 chars per token', () => {
    expect(estimateTokens('a'.repeat(400))).toBe(100);
    expect(estimateTokens('')).toBe(0);
  });

  it('knows model windows', () => {
    expect(contextWindowFor('MiniMax-M3')).toBe(1_000_000);
    expect(contextWindowFor('MiniMax-M2.5-highspeed')).toBe(204_800);
  });
});
