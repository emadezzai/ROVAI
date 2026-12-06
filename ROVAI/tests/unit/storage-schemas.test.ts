import { describe, it, expect } from 'vitest';
import {
  SettingsSchema,
  ConversationSchema,
  MemorySchema,
  TraceSchema,
} from '../../src/shared/storage/schemas';

describe('14.T1 — Unit test: Storage Schemas', () => {
  it('SettingsSchema parses empty object into complete defaults', () => {
    const defaults = SettingsSchema.parse({});
    expect(defaults.model).toBe('default');
    expect(defaults.theme).toBe('system');
    expect(defaults.sidecarPosition).toBe('right');
    expect(defaults.autoOpenSidecar).toBe(true);
    expect(defaults.voiceEnabled).toBe(true);
    expect(defaults.language).toBe('en');
    expect(defaults.blockedDomains).toEqual([]);
    expect(defaults.shortcuts).toEqual({});
  });

  it('SettingsSchema throws when model is empty string', () => {
    expect(() => SettingsSchema.parse({ model: '' })).toThrow();
  });

  it('SettingsSchema throws on invalid theme', () => {
    expect(() => SettingsSchema.parse({ theme: 'sepia' as any })).toThrow();
  });

  it('SettingsSchema strips legacy apiKey field', () => {
    const parsed = SettingsSchema.parse({ apiKey: 'sk-legacy-1234567890' }) as Record<string, unknown>;
    expect(parsed.apiKey).toBeUndefined();
  });

  it('ConversationSchema validates conversation with messages', () => {
    const conv = ConversationSchema.parse({
      id: 'conv_123',
      title: 'Test Discussion',
      messages: [
        { id: 'm1', role: 'user', content: 'Hello!' },
        { id: 'm2', role: 'assistant', content: 'Hi there!' },
      ],
    });
    expect(conv.id).toBe('conv_123');
    expect(conv.title).toBe('Test Discussion');
    expect(conv.messages.length).toBe(2);
    expect(conv.pinned).toBe(false);
  });

  it('ConversationSchema preserves course lesson metadata across chat switches', () => {
    const conv = ConversationSchema.parse({
      id: 'course-1',
      title: 'Course',
      messages: [
        {
          id: 'lesson-2',
          role: 'assistant',
          content: 'lesson',
          courseSessionId: 'session-1',
          courseLessonIdx: 1,
        },
      ],
    });
    expect(conv.messages[0].courseSessionId).toBe('session-1');
    expect(conv.messages[0].courseLessonIdx).toBe(1);
  });

  it('MemorySchema validates valid memory entry', () => {
    const mem = MemorySchema.parse({
      id: 'mem_1',
      content: 'User prefers concise responses',
      tags: ['preference', 'style'],
    });
    expect(mem.id).toBe('mem_1');
    expect(mem.source).toBe('user');
    expect(mem.tags).toContain('preference');
  });

  it('TraceSchema validates execution trace log', () => {
    const trace = TraceSchema.parse({
      id: 'tr_1',
      taskId: 'task_abc',
      action: 'click',
      data: { x: 100, y: 200 },
    });
    expect(trace.taskId).toBe('task_abc');
    expect(trace.action).toBe('click');
  });
});
