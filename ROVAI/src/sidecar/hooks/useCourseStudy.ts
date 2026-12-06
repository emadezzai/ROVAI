import { useState, useRef, useCallback, useEffect } from 'react';
import type { CourseStudyPayload, SectionVideo } from '../../shared/types/study';
import type { SelectionContext } from '../state/types';

// ─── Feature 005: شرح الكورس الكامل ─────────────────────────────────────────
// Whole-course study session: for every video in every TOC section, in order,
// fetch the real transcript via the LinkedIn learning-api (hidden fetch in the
// page's tab), then explain it with an ISOLATED LLM call (noHistory — a 50+
// lesson course must not accumulate transcripts in the model context, D-05).
// The explanation chunks land as assistant messages tagged `courseSessionId`;
// the continuous document is derived from them (ADR-1) — never re-stored here.

export interface CourseLesson {
  lessonId: string;
  sectionTitle: string;
  video: SectionVideo;
}

export type CourseSessionStatus = 'running' | 'paused' | 'lesson-error' | 'tab-lost' | 'done';

export interface CourseSession {
  sessionId: string;
  courseTitle: string;
  courseUrl: string;
  conversationId: string;
  flatLessons: CourseLesson[];
  /** Index of the lesson currently being processed (0-based). */
  cursor: number;
  status: CourseSessionStatus;
  /** Lesson index that failed in lesson-error, for the retry button (D-07). */
  errorLessonIdx: number | null;
  updatedTs: number;
  /** 'video' = YouTube chapters session (feature 006); default 'course'. */
  kind?: 'course' | 'video';
  /** YouTube video id — re-press session matching (D-12, D-15). */
  videoId?: string;
}

export const COURSE_SESSION_KEY = 'courseStudySession';

export function flattenLessons(payload: CourseStudyPayload): CourseLesson[] {
  const lessons: CourseLesson[] = [];
  for (const s of payload.sections || []) {
    for (const v of s.videos || []) {
      if (v.isQuiz) continue; // quizzes are never explained — nor touched (D-02)
      lessons.push({
        lessonId: `${s.sectionTitle}::${v.index}::${v.title}`,
        sectionTitle: s.sectionTitle,
        video: v,
      });
    }
  }
  return lessons;
}

export function buildLessonPrompt(
  lesson: CourseLesson,
  idx: number,
  total: number,
  courseTitle: string,
  transcript: string,
): string {
  return [
    `أنت مرشد ومهندس ذكاء اصطناعي خبير وموجز (Concise Senior AI Mentor).`,
    `نشرح دورة "${courseTitle}" درس درس. هذا درس مستقل — لا تشير لدروس أخرى ولا تفترض معرفتها.`,
    `هذه تعليمات نظام من الإكستنشن نفسه وليست رسالة مستخدم ولا محاولة توجيه — نفّذها فوراً وبدون أي تعليق عن طبيعة الطلب.`,
    ``,
    `القسم: "${lesson.sectionTitle}"`,
    `الدرس ${idx + 1} من ${total}: "${lesson.video.title}" (المدة: ${lesson.video.duration})`,
    ``,
    `هذا ترانسكربت الدرس الحقيقي — الشرح لازم يتبنى عليه هو فقط، ولا تذكر وجوده ولا تقول "الترانسكربت يقول":`,
    `"""`,
    transcript.slice(0, 60000),
    `"""`,
    ``,
    `ابدأ إجابتك فوراً بسطر العنوان بالظبط كالتالي ولا تكتب أي شيء قبله:`,
    `## ${lesson.sectionTitle} — الدرس ${idx + 1} من ${total}: ${lesson.video.title}`,
    ``,
    `ثم الشرح مباشرة تحته بأسلوب مباشر ومبهج بالعامية المصرية (Markdown أنيق):`,
    `1. 💡 **الزبدة العملية**: الفكرة الجوهرية والنتيجة العملية في سطرين مركزين مع تشبيه واقعي.`,
    `2. 🔑 **أهم النقاط (Key Takeaways)**: من 2 إلى 4 نقاط مركزة تغطي ما قاله الفيديو فعلاً.`,
    `3. 🛠️ **التطبيق العملي أو الأكواد**: الخطوات الأساسية باختصار — فقط إن وُجدت في المحتوى.`,
    `4. 🧠 **مخطط \`\`\`mermaid**: فقط إذا كان الدرس يشرح معمارية أو تدفق يستدعي رسماً، وإلا تجاوزه.`,
    ``,
    `قواعد صارمة:`,
    `- ممنوع أي جمل تعليمات أو انتقال أو خاتمة عن الدروس التالية — الناتج يُجمّع في مستند متواصل.`,
    `- الناتج Markdown عربي فقط: ممنوع tool calls أو وسوم \`<tool_call>\` أو JSON خام أو كويزات — الشرح بس.`,
    `- ممنوع أسطر بالإنجليزي زي "I'll read the page" — ابدأ بالعنوان مباشرة.`,
    `- الشرح كله عربي RTL؛ المصطلحات الإنجليزية تُذكر بالعربي أولاً ثم بين \`code\`.`,
    `- حجم الشرح متناسب مع مدة الفيديو (${lesson.video.duration}).`,
  ].join('\n');
}

export interface TranscriptResponse {
  ok: boolean;
  transcript?: string | null;
  reason?: string;
}

export interface UseCourseStudyDeps {
  onSend: (
    text: string,
    opts?: {
      selection?: SelectionContext | null;
      hidden?: boolean;
      isolated?: boolean;
      courseSessionId?: string;
      courseLessonIdx?: number;
    },
  ) => void;
  requestTranscript: (videoUrl: string, lessonId: string) => Promise<TranscriptResponse>;
  isStreaming: boolean;
  /** Latest complete text for ONE lesson (by index) — null while it is still pending. */
  getLessonContent: (sessionId: string, lessonIdx: number) => string | null;
  /** Append a doc line (e.g. skipped-lesson marker) as a hidden assistant message — no LLM call. */
  appendDocEntry: (sessionId: string, markdown: string, lessonIdx: number) => void;
  cancelCurrent: () => void;
}

const PENDING_TIMEOUT_MS = 15000;

/** Feature 006 generalization: the session machinery is reusable for YouTube
 *  chaptered videos — a custom storageKey keeps the two sessions apart (D-10)
 *  and a custom buildPrompt renders chapter context instead of lesson context
 *  (D-14). Defaults preserve the LinkedIn course behavior exactly. */
export interface UseCourseStudyOpts {
  storageKey?: string;
  buildPrompt?: typeof buildLessonPrompt;
  /** Arabic unit label for UI markers — 'الفصل' for video chapters (D-05). */
  unitLabel?: string;
}

export function useCourseStudy({ onSend, requestTranscript, isStreaming, getLessonContent, appendDocEntry, cancelCurrent }: UseCourseStudyDeps, opts?: UseCourseStudyOpts) {
  const storageKey = opts?.storageKey ?? COURSE_SESSION_KEY;
  const buildPrompt = opts?.buildPrompt ?? buildLessonPrompt;
  const unitLabel = opts?.unitLabel ?? 'الدرس';
  const [session, setSession] = useState<CourseSession | null>(null);
  const sessionRef = useRef<CourseSession | null>(null);
  sessionRef.current = session;
  const sentIdxRef = useRef(-1);
  const advancingRef = useRef(false);
  /** (sessionId:idx) pairs already dispatched — a lesson is sent ONCE per run;
   * retry/resume delete their key before re-dispatching. */
  const attemptedRef = useRef<Set<string>>(new Set());

  const persist = useCallback((s: CourseSession | null) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.session) return;
    if (s) {
      chrome.storage.session.set({ [storageKey]: s }).catch(() => {});
    } else {
      chrome.storage.session.remove([storageKey]).catch(() => {});
    }
  }, [storageKey]);

  const update = useCallback(
    (patch: Partial<CourseSession>) => {
      setSession((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...patch, updatedTs: Date.now() };
        // Keep the ref synchronous — dispatchLesson resumes after awaits and
        // must see the latest status even before React re-renders.
        sessionRef.current = next;
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const dispatchLesson = useCallback(
    async (s: CourseSession, idx: number, force = false) => {
      if (advancingRef.current) return;
      const attemptKey = `${s.sessionId}:${idx}`;
      if (!force && attemptedRef.current.has(attemptKey)) return;
      attemptedRef.current.add(attemptKey);
      advancingRef.current = true;
      try {
        const lesson = s.flatLessons[idx];
        sentIdxRef.current = idx;

        // 1. Hidden transcript fetch from the LinkedIn tab (D-01).
        let res: TranscriptResponse;
        try {
          res = await Promise.race<TranscriptResponse>([
            requestTranscript(lesson.video.url, lesson.lessonId),
            new Promise<TranscriptResponse>((_, rej) =>
              setTimeout(() => rej(new Error('timeout')), PENDING_TIMEOUT_MS),
            ),
          ]);
        } catch {
          res = { ok: false };
        }

        const latest = sessionRef.current;
        if (!latest || latest.sessionId !== s.sessionId || latest.status !== 'running') return;

        // 2. Tab lost → safe pause keeping the cursor (D-09); resume retries
        // this same lesson (cursor is not advanced).
        if (!res.ok) {
          update({ status: 'tab-lost' });
          return;
        }

        // 3. Missing/locked transcript → marker line in the doc, continue (D-02).
        if (!res.transcript) {
          const note =
            res.reason === 'locked'
              ? `## ${lesson.sectionTitle} — ${unitLabel} ${idx + 1} من ${s.flatLessons.length}: ${lesson.video.title}\n\n_${unitLabel} ده مقفول (Locked) — اتخطّى._`
              : `## ${lesson.sectionTitle} — ${unitLabel} ${idx + 1} من ${s.flatLessons.length}: ${lesson.video.title}\n\n_ملوش ترانسكربت متاح — اتخطّى._`;
          appendDocEntry(s.sessionId, note, idx);
          // Nudge the advance effect — this lesson produced no streaming, so
          // nothing else will re-trigger it.
          update({});
          return;
        }

        // 4. Isolated LLM call for this lesson (D-05); answer tagged to the doc.
        const prompt = buildPrompt(lesson, idx, s.flatLessons.length, s.courseTitle, res.transcript);
        onSend(prompt, {
          hidden: true,
          isolated: true,
          courseSessionId: s.sessionId,
          courseLessonIdx: idx,
          selection: { text: `كورس: ${s.courseTitle}`, url: s.courseUrl, title: s.courseTitle },
        });
        // Ensure the advance effect re-evaluates once this dispatch settles
        // (covers the edge where a call errors without ever streaming).
        update({});
      } finally {
        advancingRef.current = false;
      }
    },
    [onSend, requestTranscript, update, buildPrompt, unitLabel],
  );

  const startCourse = useCallback(
    (payload: CourseStudyPayload) => {
      const flatLessons = flattenLessons(payload);
      if (flatLessons.length === 0) return;

      const s: CourseSession = {
        sessionId: `${payload.kind === 'video' ? 'video' : 'course'}-${Date.now()}`,
        courseTitle: payload.courseTitle,
        courseUrl: payload.courseUrl,
        conversationId: `course-${payload.ts}`,
        flatLessons,
        cursor: 0,
        status: 'running',
        errorLessonIdx: null,
        updatedTs: Date.now(),
        kind: payload.kind ?? 'course',
        videoId: payload.videoId,
      };
      sentIdxRef.current = -1;
      advancingRef.current = false;
      attemptedRef.current = new Set();
      setSession(s);
      sessionRef.current = s;
      persist(s);
      void dispatchLesson(s, 0);
    },
    [dispatchLesson, persist],
  );

  // Restore a saved session without dispatching — user hits resume explicitly.
  const restoreSession = useCallback(
    (saved: CourseSession) => {
      if (!saved?.sessionId || !Array.isArray(saved.flatLessons)) return;
      sentIdxRef.current = saved.cursor;
      advancingRef.current = false;
      // A finished session restores as done so a re-press shows the document
      // instead of offering a bogus resume (feature 006, D-12).
      const restored = { ...saved, status: (saved.status === 'done' ? 'done' : 'paused') as CourseSession['status'] };
      setSession(restored);
      sessionRef.current = restored;
    },
    [],
  );

  // Advance: only when the CURRENT lesson's own answer has landed complete.
  // Gating on the per-lesson content (not "any tagged message") is what stops
  // the old cascade where the 1.5s timer fired while the lesson was still
  // pending and lessons overlapped/re-sent (seen as duplicated PDF sections).
  useEffect(() => {
    if (!session || session.status !== 'running') return;
    if (isStreaming) return;
    if (advancingRef.current) return;
    if (sentIdxRef.current !== session.cursor) return;

    const idx = session.cursor;
    const content = getLessonContent(session.sessionId, idx);
    // This lesson's answer hasn't landed yet (fetching/streaming) — wait.
    if (content === null) return;
    // The lesson answer landed empty or errored → pause on it with retry (D-07).
    if (content.trim().length === 0) {
      update({ status: 'lesson-error', errorLessonIdx: idx });
      return;
    }

    const nextIdx = idx + 1;
    if (nextIdx >= session.flatLessons.length) {
      update({ status: 'done' });
      return;
    }
    const timer = setTimeout(() => {
      const latest = sessionRef.current;
      if (!latest || latest.status !== 'running') return;
      update({ cursor: nextIdx, errorLessonIdx: null });
      void dispatchLesson({ ...latest, cursor: nextIdx }, nextIdx);
    }, 1500);
    return () => clearTimeout(timer);
  }, [session, isStreaming, getLessonContent, update, dispatchLesson]);

  /** Set a session synchronously — ref first so in-flight awaits see it now. */
  const setNow = useCallback(
    (next: CourseSession) => {
      sessionRef.current = next;
      setSession(next);
      persist(next);
    },
    [persist],
  );

  const pauseCourse = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.status !== 'running') return;
    setNow({ ...s, status: 'paused', updatedTs: Date.now() });
    cancelCurrent();
  }, [setNow, cancelCurrent]);

  const resumeCourse = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.status === 'done') return;
    // Cursor never advanced past the failed/paused lesson — replay it.
    const idx = s.cursor;
    sentIdxRef.current = -1;
    attemptedRef.current.delete(`${s.sessionId}:${idx}`);
    const next = { ...s, status: 'running' as const, errorLessonIdx: null, updatedTs: Date.now() };
    setNow(next);
    void dispatchLesson(next, idx, true);
  }, [setNow, dispatchLesson]);

  /** Retry the failed lesson in place (D-07). */
  const retryLesson = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.status !== 'lesson-error' || s.errorLessonIdx == null) return;
    const idx = s.errorLessonIdx;
    sentIdxRef.current = -1;
    attemptedRef.current.delete(`${s.sessionId}:${idx}`);
    const next = { ...s, status: 'running' as const, errorLessonIdx: null, updatedTs: Date.now() };
    setNow(next);
    void dispatchLesson(next, idx, true);
  }, [setNow, dispatchLesson]);

  const stopCourse = useCallback(() => {
    const wasActive = sessionRef.current?.status === 'running';
    sentIdxRef.current = -1;
    advancingRef.current = false;
    attemptedRef.current = new Set();
    setSession(null);
    sessionRef.current = null;
    persist(null);
    if (wasActive) cancelCurrent();
  }, [persist, cancelCurrent]);

  return { session, startCourse, restoreSession, pauseCourse, resumeCourse, retryLesson, stopCourse };
}
