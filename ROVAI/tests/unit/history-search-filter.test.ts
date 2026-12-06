import { describe, it, expect } from 'vitest';
import { durableHistoryMessages, filterHistory, type HistoryEntry } from '../../src/sidecar/hooks/useHistory';
import type { Message } from '../../src/sidecar/state/types';

const e = (id: string, searchText: string): HistoryEntry => ({
  id, title: id, updatedAt: 1, messageCount: 1, pinned: false, searchText,
});

describe('conversation search', () => {
  const entries = [
    e('a', 'pricing research tell me about saas pricing'),
    e('b', 'ترجمة الصفحة ترجم هذا النص'),
    e('c', 'react hooks how do useEffect deps work'),
  ];

  it('matches body text not just title', () => {
    expect(filterHistory(entries, 'saas').map((x) => x.id)).toEqual(['a']);
  });

  it('matches Arabic text', () => {
    expect(filterHistory(entries, 'ترجم').map((x) => x.id)).toEqual(['b']);
  });

  it('empty query returns all', () => {
    expect(filterHistory(entries, '  ')).toHaveLength(3);
  });

  it('stores visible course explanations but excludes internal transcript prompts', () => {
    const messages: Message[] = [
      { id: 'start', role: 'user', content: '📚 شرح كورس كامل: Demo', status: 'complete', timestamp: 1 },
      { id: 'prompt', role: 'user', content: 'internal transcript', status: 'complete', timestamp: 2, hidden: true, ephemeral: true },
      { id: 'lesson', role: 'assistant', content: '## الدرس 1', status: 'complete', timestamp: 3, courseSessionId: 'course-1' },
    ];
    expect(durableHistoryMessages(messages).map((m) => m.id)).toEqual(['start', 'lesson']);
  });
});
