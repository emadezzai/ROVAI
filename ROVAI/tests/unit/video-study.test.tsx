import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  useVideoStudy,
  buildChapterPrompt,
  videoPayloadToCoursePayload,
  shouldStartNewSession,
  VIDEO_SESSION_KEY,
} from '../../src/sidecar/hooks/useVideoStudy';
import type { UseVideoStudyDeps } from '../../src/sidecar/hooks/useVideoStudy';
import type { CourseLesson } from '../../src/sidecar/hooks/useCourseStudy';
import type { VideoStudyPayload, TranscriptSegment } from '../../src/content/transcript';
import { CourseDocumentView } from '../../src/sidecar/components/CourseDocumentView';
import type { CourseSession } from '../../src/sidecar/hooks/useCourseStudy';
import type { Message } from '../../src/sidecar/state/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const payload: VideoStudyPayload = {
  videoId: 'cs50abc',
  videoTitle: 'CS50 Lecture 0',
  videoUrl: 'https://www.youtube.com/watch?v=cs50abc',
  chapters: [
    { time: 0, title: 'Intro' },
    { time: 60, title: 'Scratch' },
    { time: 120, title: 'C' },
  ],
  ts: Date.now(),
};

const seg = (time: number | null, text: string): TranscriptSegment => ({ time, text });

const timedSegments = [
  seg(0, 'welcome words'),
  seg(30, 'still intro'),
  seg(70, 'scratch content'),
  seg(130, 'c content'),
];

function renderHook(overrides: Partial<UseVideoStudyDeps> = {}, streaming = { current: false }) {
  const deps: UseVideoStudyDeps = {
    onSend: vi.fn(),
    isStreaming: streaming.current,
    getLessonContent: vi.fn(() => 'chapter explanation'),
    appendDocEntry: vi.fn(),
    cancelCurrent: vi.fn(),
    ...overrides,
  };
  let hook: ReturnType<typeof useVideoStudy>;
  const C: React.FC = () => {
    deps.isStreaming = streaming.current;
    hook = useVideoStudy(deps);
    return null;
  };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return {
    deps,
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

describe('buildChapterPrompt (D-05, D-14)', () => {
  it('scopes the shared explain rules to one chapter with a strict heading', () => {
    const lesson: CourseLesson = {
      lessonId: 'x',
      sectionTitle: 'CS50 Lecture 0',
      video: { index: 1, title: 'Scratch', duration: '', url: 'u#chapter=1' },
    };
    const p = buildChapterPrompt(lesson, 1, 3, 'CS50 Lecture 0', 'CHAPTER_TRANSCRIPT');
    expect(p).toContain('CHAPTER_TRANSCRIPT');
    expect(p).toContain('## الفصل 2 من 3: Scratch');
    expect(p).toContain('الفصل 2 من 3: "Scratch"');
    // Same "اشرح الدرس" rules are embedded (D-14).
    expect(p).toContain('ليس تلخيصًا');
    expect(p).toContain('ممنوع حذف أي معلومة');
    // No forward-references, no tools/quizzes.
    expect(p).toContain('ممنوع تشير لفصول تانية');
    expect(p).toContain('ممنوع tool calls');
  });
});

describe('videoPayloadToCoursePayload', () => {
  it('maps chapters to a single pseudo-section with kind=video', () => {
    const p = videoPayloadToCoursePayload(payload, payload.chapters);
    expect(p.kind).toBe('video');
    expect(p.videoId).toBe('cs50abc');
    expect(p.courseTitle).toBe('CS50 Lecture 0');
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0].videos.map((v) => v.title)).toEqual(['Intro', 'Scratch', 'C']);
    expect(p.sections[0].videos[1].url).toContain('#chapter=1');
  });
});

describe('shouldStartNewSession (D-12)', () => {
  it('refuses a new session for the same videoId, allows a different one', () => {
    expect(shouldStartNewSession({ videoId: 'cs50abc' }, 'cs50abc')).toBe(false);
    expect(shouldStartNewSession({ videoId: 'cs50abc' }, 'other')).toBe(true);
    expect(shouldStartNewSession(null, 'cs50abc')).toBe(true);
    expect(shouldStartNewSession(undefined, 'cs50abc')).toBe(true);
  });
});

describe('useVideoStudy hook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends one isolated hidden call per chapter, in chapter order (AC-05, D-06)', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startVideo(payload, timedSegments);
    });
    expect(h.hook.session?.status).toBe('running');
    expect(h.hook.session?.kind).toBe('video');
    expect(h.hook.session?.videoId).toBe('cs50abc');
    expect(h.hook.session?.flatLessons).toHaveLength(3);

    // chapter 0 dispatched immediately with its slice only (R-01: no fetch)
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    const [p0, o0] = (h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(p0).toContain('welcome words\nstill intro');
    expect(p0).toContain('## الفصل 1 من 3: Intro');
    expect(p0).not.toContain('scratch content');
    expect(o0.isolated).toBe(true);
    expect(o0.hidden).toBe(true);
    expect(o0.courseSessionId).toMatch(/^video-/);

    // advance through chapters 1 and 2 → done
    await act(async () => { vi.advanceTimersByTimeAsync(1600); });
    expect((h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2);
    const [p1] = (h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls[1];
    expect(p1).toContain('scratch content');
    expect(p1).toContain('## الفصل 2 من 3: Scratch');
    await act(async () => { vi.advanceTimersByTimeAsync(1600); });
    expect((h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls.length).toBe(3);
    const [p2] = (h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(p2).toContain('c content');
    expect(p2).toContain('## الفصل 3 من 3: C');
    await act(async () => { vi.advanceTimersByTimeAsync(1600); });
    expect(h.hook.session?.status).toBe('done');
    await h.unmount();
  });

  it('skips a chapter with no transcript range and continues (AC-07, D-07)', async () => {
    const h = renderHook();
    await h.render();
    // No segments between 60 and 120 → chapter "Scratch" slice is null.
    const segments = [seg(0, 'intro'), seg(130, 'c content')];
    await act(async () => {
      h.hook.startVideo(payload, segments);
    });
    await act(async () => { vi.advanceTimersByTimeAsync(1600); });
    // chapter 0 sent; chapter 1 produced a doc marker instead of an LLM call
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    const note = (h.deps.appendDocEntry as ReturnType<typeof vi.fn>).mock.calls[0]?.[1];
    expect(note).toContain('الفصل 2 من 3');
    expect(note).toContain('اتخطّى');
    await act(async () => { vi.advanceTimersByTimeAsync(1600); });
    expect(h.deps.onSend).toHaveBeenCalledTimes(2);
    await h.unmount();
  });

  it('collapses to a single-chapter session when segments carry no timestamps (AC-04, D-03)', async () => {
    const h = renderHook();
    await h.render();
    const untimed = [seg(null, 'whole'), seg(null, 'transcript')];
    await act(async () => {
      h.hook.startVideo(payload, untimed);
    });
    expect(h.hook.session?.flatLessons).toHaveLength(1);
    expect(h.deps.onSend).toHaveBeenCalledTimes(1);
    const [p] = (h.deps.onSend as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(p).toContain('whole\ntranscript');
    expect(p).toContain('## الفصل 1 من 1: CS50 Lecture 0');
    await h.unmount();
  });

  it('pauses, resumes and stops like the course session (D-09)', async () => {
    const h = renderHook();
    await h.render();
    await act(async () => {
      h.hook.startVideo(payload, timedSegments);
      h.hook.pauseCourse();
    });
    expect(h.hook.session?.status).toBe('paused');
    expect(h.deps.cancelCurrent).toHaveBeenCalledTimes(1);
    await act(async () => {
      h.hook.resumeCourse();
    });
    expect(h.hook.session?.status).toBe('running');
    await act(async () => {
      h.hook.stopCourse();
    });
    expect(h.hook.session).toBeNull();
    await h.unmount();
  });

  it('persists under the dedicated videoStudySession key (D-10)', async () => {
    const setSpy = vi.fn(async () => {});
    const original = globalThis.chrome;
    (globalThis as { chrome?: unknown }).chrome = {
      storage: { session: { set: setSpy, remove: vi.fn(async () => {}) } },
      runtime: { id: 'test' },
    };
    try {
      const h = renderHook();
      await h.render();
      await act(async () => {
        h.hook.startVideo(payload, timedSegments);
      });
      expect(setSpy).toHaveBeenCalledWith(
        expect.objectContaining({ [VIDEO_SESSION_KEY]: expect.objectContaining({ kind: 'video', videoId: 'cs50abc' }) }),
      );
      await h.unmount();
    } finally {
      (globalThis as { chrome?: unknown }).chrome = original;
    }
  });
});

describe('CourseDocumentView for video sessions (D-09)', () => {
  const videoSession: CourseSession = {
    sessionId: 'video-x',
    courseTitle: 'CS50 Lecture 0',
    courseUrl: 'https://www.youtube.com/watch?v=cs50abc',
    conversationId: 'video-1',
    flatLessons: [
      { lessonId: 'a', sectionTitle: 'CS50', video: { index: 0, title: 'Intro', duration: '', url: 'u#chapter=0' } },
      { lessonId: 'b', sectionTitle: 'CS50', video: { index: 1, title: 'C', duration: '', url: 'u#chapter=1' } },
    ],
    cursor: 0,
    status: 'running',
    errorLessonIdx: null,
    updatedTs: Date.now(),
    kind: 'video',
    videoId: 'cs50abc',
  };
  const docMsgs: Message[] = [
    { id: 'm1', role: 'assistant', content: '## الفصل 1 من 2: Intro\n\nشرح', status: 'complete', timestamp: 1, courseSessionId: 'video-x', courseLessonIdx: 0 },
  ];

  it('renders chapter labels and the video header', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <CourseDocumentView
          session={videoSession}
          messages={docMsgs}
          onPause={() => {}}
          onResume={() => {}}
          onRetry={() => {}}
          onStop={() => {}}
        />,
      );
    });
    expect(container.textContent).toContain('▶️ شرح فيديو: CS50 Lecture 0');
    expect(container.textContent).toContain('الفصل 1 من 2');
    expect(container.textContent).toContain('مستند الشرح المتواصل');
    await act(async () => root.unmount());
    container.remove();
  });

  it('keeps course wording untouched for kind=course (regression)', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <CourseDocumentView
          session={{ ...videoSession, kind: 'course', videoId: undefined }}
          messages={docMsgs}
          onPause={() => {}}
          onResume={() => {}}
          onRetry={() => {}}
          onStop={() => {}}
        />,
      );
    });
    expect(container.textContent).toContain('📚 شرح كورس: CS50 Lecture 0');
    expect(container.textContent).toContain('الدرس 1 من 2');
    await act(async () => root.unmount());
    container.remove();
  });
});
