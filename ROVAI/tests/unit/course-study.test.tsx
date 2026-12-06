import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  useCourseStudy,
  flattenLessons,
  buildLessonPrompt,
  type CourseSession,
  type UseCourseStudyDeps,
} from '../../src/sidecar/hooks/useCourseStudy';
import type { CourseStudyPayload } from '../../src/shared/types/study';
import { courseDocumentMarkdown } from '../../src/sidecar/components/CourseDocumentView';
import { sanitizeCourseMarkdown } from '../../src/shared/export/sanitize';
import { renderMarkdown, wrapLessonSections } from '../../src/export/print';
import type { Message } from '../../src/sidecar/state/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const samplePayload: CourseStudyPayload = {
  courseTitle: 'Build with AI Agents',
  courseUrl: 'https://www.linkedin.com/learning/ai-agents',
  sections: [
    {
      sectionTitle: '1. Intro',
      videos: [
        { index: 1, title: 'Welcome', duration: '2m', url: 'https://www.linkedin.com/learning/ai-agents/welcome' },
        { index: 2, title: 'Setup', duration: '5m', url: 'https://www.linkedin.com/learning/ai-agents/setup' },
      ],
    },
    {
      sectionTitle: '2. Build',
      videos: [
        { index: 1, title: 'First agent', duration: '9m', url: 'https://www.linkedin.com/learning/ai-agents/first-agent' },
      ],
    },
  ],
  ts: Date.now(),
};

function renderHook(overrides: Partial<UseCourseStudyDeps> = {}, streaming = { current: false }) {
  const deps: UseCourseStudyDeps = {
    onSend: vi.fn(),
    requestTranscript: vi.fn(async () => ({ ok: true, transcript: 'transcript text' })),
    isStreaming: streaming.current,
    getLessonContent: vi.fn(() => 'lesson explanation'),
    appendDocEntry: vi.fn(),
    cancelCurrent: vi.fn(),
    ...overrides,
  };
  let hook: ReturnType<typeof useCourseStudy>;
  const C: React.FC = () => {
    deps.isStreaming = streaming.current;
    hook = useCourseStudy(deps);
    return null;
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return {
    deps,
    streaming,
    get hook() {
      return hook!;
    },
    async render() {
      await act(async () => {
        root.render(<C />);
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('course study helpers', () => {
  it('excludes quiz/exam TOC entries from the lesson list entirely', () => {
    const payload: CourseStudyPayload = {
      ...samplePayload,
      sections: [
        {
          sectionTitle: '1. Intro',
          videos: [
            { index: 1, title: 'Welcome', duration: '2m', url: 'https://www.linkedin.com/learning/c/v1' },
            { index: 2, title: 'Chapter Quiz', duration: '14 questions', url: 'https://www.linkedin.com/learning/c/quiz', isQuiz: true },
            { index: 3, title: 'Setup', duration: '5m', url: 'https://www.linkedin.com/learning/c/v2' },
          ],
        },
      ],
    };
    const lessons = flattenLessons(payload);
    expect(lessons.map((l) => l.video.title)).toEqual(['Welcome', 'Setup']);
  });

  it('flattens lessons across sections in TOC order with global numbering', () => {
    const lessons = flattenLessons(samplePayload);
    expect(lessons).toHaveLength(3);
    expect(lessons[0].video.title).toBe('Welcome');
    expect(lessons[1].video.title).toBe('Setup');
    expect(lessons[2].sectionTitle).toBe('2. Build');
    expect(lessons[2].video.title).toBe('First agent');
  });

  it('lesson prompt carries the real transcript, heading and no-instructions rule', () => {
    const lesson = flattenLessons(samplePayload)[0];
    const prompt = buildLessonPrompt(lesson, 0, 3, 'Build with AI Agents', 'TRANSCRIPT_BODY');
    expect(prompt).toContain('TRANSCRIPT_BODY');
    expect(prompt).toContain('## 1. Intro — الدرس 1 من 3: Welcome');
    expect(prompt).toContain('ممنوع أي جمل تعليمات');
    // No per-lesson quiz in course docs (pure continuous explanation).
    expect(prompt).not.toContain('كويز ```quiz');
    expect(prompt).toContain('الزبدة العملية');
  });

  it('sanitizes agent reflections and repeated headings inside one lesson response', () => {
    const dirty = [
      '## Introduction — الدرس 1 من 6: Welcome',
      '',
      '**الزبدة:** الشرح الصحيح',
      '',
      'I notice the user asked for an explanation. The system reminder says quiz interaction.',
      '',
      '## Introduction — الدرس 1 من 6: Welcome',
      '',
      '**الزبدة:** نسخة مكررة',
    ].join('\n');
    const clean = sanitizeCourseMarkdown(dirty);
    expect(clean).toContain('الشرح الصحيح');
    expect(clean).not.toContain('I notice');
    expect(clean).not.toContain('نسخة مكررة');
  });

  it('wraps each PDF lesson in its own bordered section without losing content', () => {
    const root = document.createElement('div');
    root.innerHTML = `<div class="doc">${renderMarkdown(
      '## القسم — الدرس 1 من 2: First\n\n**one**\n\n## القسم — الدرس 2 من 2: Second\n\n**two**',
    )}</div>`;
    wrapLessonSections(root);
    const sections = root.querySelectorAll('.lesson-section');
    expect(sections).toHaveLength(2);
    expect(sections[0].textContent).toContain('First');
    expect(sections[0].textContent).toContain('one');
    expect(sections[1].textContent).toContain('Second');
    expect(sections[1].textContent).toContain('two');
  });

  it('print rendering preserves every lesson in an assembled six-lesson document', () => {
    const markdown = Array.from(
      { length: 6 },
      (_, i) => `## القسم — الدرس ${i + 1} من 6: Lesson ${i + 1}\n\n**مهم ${i + 1}**`,
    ).join('\n\n');
    const html = renderMarkdown(markdown);
    for (let i = 1; i <= 6; i++) {
      expect(html).toContain(`Lesson ${i}`);
      expect(html).toContain(`مهم ${i}`);
    }
    expect(html.match(/<h2/g)).toHaveLength(6);
  });

  it('document assembly keeps ONE section per lesson — retries replace older copies, ordered by lesson', () => {
    const msgs: Message[] = [
      { id: 'a1', role: 'assistant', content: 'lesson one v1', status: 'complete', timestamp: 2, courseSessionId: 's1', courseLessonIdx: 0 },
      { id: 'a2', role: 'assistant', content: 'lesson two', status: 'complete', timestamp: 3, courseSessionId: 's1', courseLessonIdx: 1 },
      { id: 'a3', role: 'assistant', content: 'lesson one v2 (retry)', status: 'complete', timestamp: 4, courseSessionId: 's1', courseLessonIdx: 0 },
    ];
    const doc = courseDocumentMarkdown(msgs, 's1');
    expect(doc).not.toContain('lesson one v1');
    expect(doc).toContain('lesson one v2 (retry)');
    expect(doc.indexOf('lesson one v2 (retry)')).toBeLessThan(doc.indexOf('lesson two'));
  });

  it('document assembly concatenates only complete tagged lesson answers', () => {
    const msgs: Message[] = [
      { id: 'u1', role: 'user', content: 'hi', status: 'complete', timestamp: 1 },
      { id: 'a1', role: 'assistant', content: 'lesson one', status: 'complete', timestamp: 2, courseSessionId: 's1' },
      { id: 'a2', role: 'assistant', content: 'other chat', status: 'complete', timestamp: 3 },
      { id: 'a3', role: 'assistant', content: 'lesson two', status: 'complete', timestamp: 4, courseSessionId: 's1', hidden: true },
      { id: 'a4', role: 'assistant', content: '', status: 'streaming', timestamp: 5, courseSessionId: 's1' },
    ];
    expect(courseDocumentMarkdown(msgs, 's1')).toBe('lesson one\n\nlesson two');
  });
});

describe('useCourseStudy hook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches transcript then sends an isolated hidden lesson call in TOC order', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
    });
    expect(h.hook.session?.status).toBe('running');
    expect(h.deps.requestTranscript).toHaveBeenCalledWith(
      'https://www.linkedin.com/learning/ai-agents/welcome',
      expect.any(String),
    );
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    const [prompt, opts] = (h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(prompt).toContain('transcript text');
    expect(opts.hidden).toBe(true);
    expect(opts.isolated).toBe(true);
    expect(opts.courseSessionId).toMatch(/^course-/);
    await h.unmount();
  });

  it('advances to the next lesson after streaming settles, then done', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
    });
    // lesson 0 done streaming → wait past the 1.5s advance timer
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    expect((h.deps.requestTranscript as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2);
    expect(h.hook.session?.cursor).toBe(1);
    // complete all lessons
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    expect(h.hook.session?.status).toBe('done');
    await h.unmount();
  });

  it('skips a missing-transcript lesson with a doc marker and continues (D-02)', async () => {
    const h = renderHook({
      requestTranscript: vi.fn(async () => ({ ok: true, transcript: null, reason: 'missing' })),
    });
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
    });
    expect(h.deps.appendDocEntry).toHaveBeenCalledTimes(1);
    expect((h.deps.appendDocEntry as ReturnType<typeof vi.fn>).mock.calls[0][1]).toContain('اتخطّى');
    expect(h.deps.onSend).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    expect((h.deps.requestTranscript as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2);
    await h.unmount();
  });

  it('marks tab-lost when the tab relay fails and resumes from same lesson', async () => {
    const h = renderHook({ requestTranscript: vi.fn(async () => ({ ok: false })) });
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
    });
    expect(h.hook.session?.status).toBe('tab-lost');

    // Back on the course tab → resume refetches the same lesson.
    (h.deps.requestTranscript as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true, transcript: 't' });
    await act(async () => {
      h.hook.resumeCourse();
    });
    expect(h.hook.session?.status).toBe('running');
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    await h.unmount();
  });

  it('enters lesson-error on an empty lesson answer and retries that lesson (D-07)', async () => {
    const getLessonContent = vi.fn(() => '');
    const h = renderHook({ getLessonContent });
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
    });
    await act(async () => {
      vi.advanceTimersByTimeAsync(100);
    });
    expect(h.hook.session?.status).toBe('lesson-error');
    expect(h.hook.session?.errorLessonIdx).toBe(0);

    getLessonContent.mockReturnValue('ok now');
    await act(async () => {
      h.hook.retryLesson();
    });
    expect(h.deps.onSend).toHaveBeenCalledTimes(2);
    expect(h.hook.session?.status).toBe('running');
    await h.unmount();
  });

  it('pauses without dispatching and resumes from the cursor (D-04)', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
      h.hook.pauseCourse();
    });
    await act(async () => {
      vi.advanceTimersByTimeAsync(3000);
    });
    // Paused before the transcript fetch resolved — the lesson was NOT sent.
    expect(h.deps.onSend).toHaveBeenCalledTimes(0);
    expect(h.deps.cancelCurrent).toHaveBeenCalledTimes(1);
    expect(h.hook.session?.status).toBe('paused');

    await act(async () => {
      h.hook.resumeCourse();
    });
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTimeAsync(1600);
    });
    expect(h.hook.session?.cursor).toBe(1);
    await h.unmount();
  });

  it('stops the active LLM request and clears the persisted session', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startCourse(samplePayload);
      h.hook.stopCourse();
    });
    expect(h.deps.cancelCurrent).toHaveBeenCalledTimes(1);
    expect(h.hook.session).toBeNull();
    await h.unmount();
  });

  it('restores a saved session paused at its cursor (D-10)', async () => {
    const saved: CourseSession = {
      sessionId: 'course-x',
      courseTitle: 'Build with AI Agents',
      courseUrl: samplePayload.courseUrl,
      conversationId: 'course-history-x',
      flatLessons: flattenLessons(samplePayload),
      cursor: 1,
      status: 'running',
      errorLessonIdx: null,
      updatedTs: Date.now(),
    };
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.restoreSession(saved);
    });
    expect(h.hook.session?.sessionId).toBe('course-x');
    expect(h.hook.session?.status).toBe('paused');
    expect(h.hook.session?.cursor).toBe(1);
    await h.unmount();
  });
});
