import { describe, it, expect } from 'vitest';
import { filterPaletteItems } from '../../src/sidecar/components/CommandPalette';
import type { HistoryEntry } from '../../src/sidecar/hooks/useHistory';
import type { Skill } from '../../src/shared/skills/schema';

const conv = (id: string, title: string): HistoryEntry => ({
  id, title, updatedAt: 1, messageCount: 3, pinned: false,
});
const skill = (id: string, slug: string, name: string): Skill => ({
  id, slug, name, description: `${name} desc`, icon: '⚡', enabled: true,
  builtin: false, kind: 'prompt', instructions: '', scope: 'user',
  createdAt: 0, updatedAt: 0,
});

describe('filterPaletteItems', () => {
  const conversations = [conv('a', 'Pricing research'), conv('b', 'ترجمة الصفحة')];
  const skills = [skill('s1', 'summarize', 'Summarize'), skill('s2', 'translate', 'Translate')];
  const actions = [{ id: 'new-chat', label: 'New chat' }];

  it('matches conversations by title', () => {
    const items = filterPaletteItems('pricing', conversations, skills, actions);
    expect(items[0].kind).toBe('conversation');
    expect(items.length).toBe(1);
  });

  it('matches skills by slug and name', () => {
    const items = filterPaletteItems('summ', conversations, skills, actions);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'skill' });
  });

  it('matches actions', () => {
    const items = filterPaletteItems('new', conversations, skills, actions);
    expect(items[0]).toMatchObject({ kind: 'action' });
  });

  it('empty query returns a mixed top-12', () => {
    const items = filterPaletteItems('', conversations, skills, actions);
    expect(items.length).toBe(5);
  });

  it('skips disabled skills', () => {
    const off = { ...skill('s3', 'hidden', 'Hidden'), enabled: false };
    const items = filterPaletteItems('hidden', [], [off], []);
    expect(items).toHaveLength(0);
  });
});
