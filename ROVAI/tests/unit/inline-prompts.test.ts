import { describe, it, expect } from 'vitest';
import { buildPrompt, INLINE_ACTIONS } from '../../src/inline/actions';

describe('7.T2 — File test: action prompts', () => {
  it('defines the inline actions', () => {
    expect(INLINE_ACTIONS).toEqual([
      'ask',
      'summarize',
      'explain',
      'translate',
      'define',
      'rewrite',
      'remember',
    ]);
  });

  it('builds correct prompt for "ask" action', () => {
    const res = buildPrompt('ask', 'quantum computing');
    expect(res).toBe('Tell me more about: "quantum computing"');
  });

  it('builds correct prompt for "summarize" action', () => {
    const res = buildPrompt('summarize', 'hello world text content');
    expect(res).toBe('Summarize this:\n\nhello world text content');
  });

  it('builds correct prompt for "explain" action', () => {
    const res = buildPrompt('explain', 'photosynthesis in plants');
    expect(res).toBe('Explain this:\n\nphotosynthesis in plants');
  });

  it('builds correct prompt for "rewrite" action', () => {
    const res = buildPrompt('rewrite', 'draft sentence with typos');
    expect(res).toBe('Rewrite this to be clearer:\n\ndraft sentence with typos');
  });

  it('trims whitespace and handles fallback actions gracefully', () => {
    const trimmed = buildPrompt('ask', '   spaced text   ');
    expect(trimmed).toBe('Tell me more about: "spaced text"');

    const custom = buildPrompt('customAction', 'sample content');
    expect(custom).toBe('customAction:\n\nsample content');
  });
});
