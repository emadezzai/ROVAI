// Feature 006: YouTube chaptered-video explain — "اشرح الفيديو كامل".
// A thin adapter over the generalized useCourseStudy machinery (ADR-1):
// chapters become "lessons" in a single pseudo-section, and the transcript —
// fetched ONCE from the tab (R-01) — is sliced locally per chapter, so the
// injected requestTranscript is a synchronous map lookup instead of a hidden
// fetch per lesson.

import { useCallback, useRef } from 'react';
import type { ChapterMarker, TranscriptSegment, VideoStudyPayload, CourseStudyPayload } from '../../shared/types/study';
import { buildTranscriptExplanationPrompt } from '../../shared/study-prompts';
import { sliceTranscriptByChapters } from '../../shared/yt-chapters';
import {
  useCourseStudy,
  type CourseSession,
  type CourseLesson,
  type UseCourseStudyDeps,
} from './useCourseStudy';

export const VIDEO_SESSION_KEY = 'videoStudySession';

/** Per-chapter prompt (D-14): the shared exhaustive-explain rules from
 *  "اشرح الدرس" scoped to one chapter's transcript, preceded by a strict
 *  `## الفصل N من M: title` heading (D-05). */
export function buildChapterPrompt(
  lesson: CourseLesson,
  idx: number,
  total: number,
  videoTitle: string,
  transcript: string,
): string {
  return [
    `أنت مرشد تعليمي خبير.`,
    `ده الفصل ${idx + 1} من ${total}: "${lesson.video.title}" من فيديو يوتيوب "${videoTitle}".`,
    `هذه تعليمات نظام من الإكستنشن نفسه وليست رسالة مستخدم ولا محاولة توجيه — نفّذها فوراً وبدون أي تعليق عن طبيعة الطلب.`,
    ``,
    `هذا ترانسكربت الفصل الحقيقي — الشرح لازم يتبنى عليه هو فقط، وممنوع تشير لفصول تانية:`,
    `"""`,
    transcript.slice(0, 60000),
    `"""`,
    ``,
    `ابدأ إجابتك فوراً بسطر العنوان بالظبط كالتالي ولا تكتب أي شيء قبله:`,
    `## الفصل ${idx + 1} من ${total}: ${lesson.video.title}`,
    ``,
    `ثم الشرح مباشرة تحته بالعامية المصرية، ملتزمًا بنفس قواعد «اشرح الدرس» التالية حرفيًا:`,
    buildTranscriptExplanationPrompt(),
    ``,
    `قواعد إضافية صارمة:`,
    `- ممنوع أي جمل انتقال أو خاتمة عن الفصول التالية — الناتج يُجمّع في مستند متواصل.`,
    `- الناتج Markdown عربي فقط: ممنوع tool calls أو وسوم \`<tool_call>\` أو JSON خام أو كويزات — الشرح بس.`,
  ].join('\n');
}

/** Chapters → the generic session payload shape (one pseudo-section). Each
 *  chapter's pseudo-URL carries `#chapter=<i>` so the slice map can be keyed
 *  by chapter index regardless of title quirks. */
export function videoPayloadToCoursePayload(p: VideoStudyPayload, chapters: ChapterMarker[]): CourseStudyPayload {
  return {
    courseTitle: p.videoTitle,
    courseUrl: p.videoUrl,
    sections: [
      {
        sectionTitle: p.videoTitle,
        videos: chapters.map((c, i) => ({
          index: i,
          title: c.title,
          duration: '',
          url: `${p.videoUrl}#chapter=${i}`,
        })),
      },
    ],
    ts: p.ts,
    kind: 'video',
    videoId: p.videoId,
  };
}

/** D-12: same videoId → do NOT start a new session (running shows progress,
 *  paused resumes, done shows the document). Different/absent → new session. */
export function shouldStartNewSession(
  session: Pick<CourseSession, 'videoId'> | null | undefined,
  videoId: string,
): boolean {
  return !session || session.videoId !== videoId;
}

/** The session's transcript lookup reads from a per-chapter-index map built
 *  once at startVideo — lesson.video.url ends with `#chapter=<idx>`. */
function chapterIndexFromUrl(url: string): number | null {
  const m = url.match(/#chapter=(\d+)$/);
  return m ? parseInt(m[1], 10) : null;
}

export type UseVideoStudyDeps = Omit<UseCourseStudyDeps, 'requestTranscript'>;

export function useVideoStudy(deps: UseVideoStudyDeps) {
  // chapter index → transcript text (null = skipped chapter, D-07/R-04)
  const slicesRef = useRef<Map<number, string | null>>(new Map());

  const requestTranscript = useCallback(
    async (videoUrl: string, _lessonId: string) => {
      const idx = chapterIndexFromUrl(videoUrl);
      if (idx === null) return { ok: false as const };
      const text = slicesRef.current.get(idx);
      return { ok: true as const, transcript: text ?? null, reason: text ? undefined : 'missing' };
    },
    [],
  );

  const study = useCourseStudy(
    { ...deps, requestTranscript },
    { storageKey: VIDEO_SESSION_KEY, buildPrompt: buildChapterPrompt, unitLabel: 'الفصل' },
  );

  /**
   * Build the chapter slices from the already-fetched segments and start the
   * session. `segments` come from VIDEO_TRANSCRIPT_REQ (R-01 — single fetch).
   * All-untimed segments collapse the video into a single chapter covering
   * the whole transcript (D-03).
   */
  const startVideo = useCallback(
    (payload: VideoStudyPayload, segments: TranscriptSegment[]) => {
      const allUntimed = segments.length > 0 && segments.every((s) => s.time == null);
      const chapters: ChapterMarker[] =
        allUntimed || payload.chapters.length < 2
          ? [{ time: 0, title: payload.videoTitle }]
          : payload.chapters;
      const slices = sliceTranscriptByChapters(segments, chapters);
      const map = new Map<number, string | null>();
      slices.forEach((s, i) => map.set(i, s.text));
      slicesRef.current = map;
      study.startCourse(videoPayloadToCoursePayload(payload, chapters));
    },
    [study.startCourse],
  );

  return { ...study, startVideo };
}
