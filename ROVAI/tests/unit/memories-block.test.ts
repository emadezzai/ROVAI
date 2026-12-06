import { describe, it, expect } from 'vitest';
import { formatMemoriesBlock } from '../../src/shared/storage/memories';
import type { Memory } from '../../src/shared/storage/schemas';

const mem = (content: string): Memory => ({
  id: 'm1', content, tags: [], source: 'user', createdAt: 1, lastAccessed: 1,
});

describe('formatMemoriesBlock', () => {
  it('returns empty string for no memories', () => {
    expect(formatMemoriesBlock([])).toBe('');
  });

  it('renders a bulleted block', () => {
    const out = formatMemoriesBlock([mem('likes dark mode'), mem('lives in Cairo')]);
    expect(out).toContain('User memories');
    expect(out).toContain('- likes dark mode');
    expect(out).toContain('- lives in Cairo');
  });
});
