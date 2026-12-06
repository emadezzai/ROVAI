import { useCallback, useRef, type Dispatch, type MutableRefObject } from 'react';
import { type CourseSession } from './useCourseStudy';
import { useVideoStudy, shouldStartNewSession } from './useVideoStudy';
import { sendToSW, MSG } from '../ipc';
import type { Action, Message, SelectionContext } from '../state/types';
import type {
  VideoStudyPayload,
  TranscriptSegment,
} from '../../shared/types/study';

export type SendFn = (
  text: string,
  opts?: {
    selection?: SelectionContext | null;
    attachments?: Array<{ dataUrl?: string; url?: string; name?: string }>;
    skillId?: string;
    explicitNoSkill?: boolean;
    replaceTurnOf?: string;
    hidden?: boolean;
    promptTitle?: string;
    isPrompt?: boolean;
    isolated?: boolean;
    readOnly?: boolean;
    courseSessionId?: string;
    courseLessonIdx?: number;
    workflowStartAt?: number;
    workflowRetryAgent?: boolean;
    skillArgs?: Record<string, string>;
  },
) => Promise<void>;

export function useStudyBridge(params: {
  dispatch: Dispatch<Action>;
  activeTabIdRef: MutableRefObject<number | null>;
  messagesRef: MutableRefObject<Message[]>;
  conversationIdRef: MutableRefObject<string | null>;
  isStreaming: boolean;
  cancelStream: () => void;
  sendPortMessage: (msg: unknown) => void;
  handleSendRef: MutableRefObject<SendFn | null>;
}) {
  const {
    dispatch,
    activeTabIdRef,
    messagesRef,
    conversationIdRef,
    isStreaming,
    cancelStream,
    sendPortMessage,
    handleSendRef,
  } = params;

  const getLessonContent = useCallback(
    (sessionId: string, lessonIdx: number): string | null => {
      const msgs = messagesRef.current.filter(
        (m) => m.role === 'assistant' && m.courseSessionId === sessionId && m.courseLessonIdx === lessonIdx,
      );
      if (msgs.length === 0) return null;
      const done = msgs.filter((m) => m.status === 'complete');
      const last = done.length ? done[done.length - 1] : msgs[msgs.length - 1];
      return last.status === 'streaming' ? null : last.content;
    },
    [messagesRef],
  );

  const appendDocEntry = useCallback(
    (sessionId: string, markdown: string, lessonIdx: number) => {
      dispatch({
        type: 'ADD_MESSAGE',
        payload: {
          id: `course-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: markdown,
          status: 'complete',
          timestamp: Date.now(),
          courseSessionId: sessionId,
          courseLessonIdx: lessonIdx,
        },
      });
    },
    [dispatch],
  );

  const cancelCourseRequest = useCallback(() => {
    cancelStream();
    const payload = conversationIdRef.current
      ? { conversationId: conversationIdRef.current }
      : undefined;
    sendPortMessage({ type: MSG.USER_CANCEL, payload });
    sendToSW({ type: MSG.USER_CANCEL, payload }).catch(() => {});
  }, [cancelStream, conversationIdRef, sendPortMessage]);

  const requestVideoTranscript = useCallback(async (): Promise<{
    ok: boolean;
    segments?: TranscriptSegment[] | null;
    reason?: string;
  }> => {
    const tabId = activeTabIdRef.current;
    if (tabId == null || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return { ok: false };
    }
    const res = (await chrome.runtime
      .sendMessage({ type: MSG.VIDEO_TRANSCRIPT_REQ, payload: { tabId } })
      .catch(() => null)) as
      | { ok?: boolean; segments?: TranscriptSegment[] | null; reason?: string }
      | null;
    if (!res) return { ok: false };
    return { ok: res.ok === true, segments: res.segments ?? null, reason: res.reason };
  }, [activeTabIdRef]);

  const {
    session: videoSession,
    startVideo,
    restoreSession: restoreVideoSession,
    pauseCourse: pauseVideo,
    resumeCourse: resumeVideo,
    retryLesson: retryVideoChapter,
    stopCourse: stopVideo,
  } = useVideoStudy({
    onSend: useCallback((text, opts) => handleSendRef.current?.(text, opts), [handleSendRef]),
    isStreaming,
    getLessonContent,
    appendDocEntry,
    cancelCurrent: cancelCourseRequest,
  });
  const pauseCourseOnLeaveRef = useRef<(() => void) | null>(null);
  pauseCourseOnLeaveRef.current = pauseVideo;
  const stopVideoRef = useRef(stopVideo);
  stopVideoRef.current = stopVideo;
  const videoSessionRef = useRef(videoSession);
  videoSessionRef.current = videoSession;
  const restoreVideoSessionRef = useRef<((s: CourseSession) => void) | null>(restoreVideoSession);
  restoreVideoSessionRef.current = restoreVideoSession;

  const startVideoExclusive = useCallback(
    async (p: VideoStudyPayload) => {
      const existing = videoSessionRef.current;
      if (!shouldStartNewSession(existing, p.videoId)) return;

      stopVideoRef.current();
      const conversationId = `video-${p.ts}`;
      dispatch({ type: 'NEW_CONVERSATION', payload: { id: conversationId } });
      dispatch({
        type: 'ADD_MESSAGE',
        payload: {
          id: `video-start-${p.ts}`,
          role: 'user',
          content: `▶️ شرح فيديو كامل: ${p.videoTitle}`,
          status: 'complete',
          timestamp: p.ts,
        },
      });

      const fail = (content: string) =>
        dispatch({
          type: 'ADD_MESSAGE',
          payload: { id: `video-err-${p.ts}`, role: 'assistant', content, status: 'error', timestamp: Date.now() },
        });
      const res = await requestVideoTranscript();
      if (!res.ok) {
        fail('⚠️ ماقدرتش أوصل لصفحة الفيديو — افتح تاب يوتيوب بتاع الفيديو وجرب تاني.');
        return;
      }
      if (!res.segments || res.segments.length === 0) {
        fail('⚠️ مفيش ترانسكربت متاح للفيديو ده — مقدرش أشرحه بالفصول.');
        return;
      }
      startVideo(p, res.segments);
    },
    [requestVideoTranscript, startVideo, dispatch],
  );
  const startVideoRef = useRef<((p: VideoStudyPayload) => Promise<void>) | null>(startVideoExclusive);
  startVideoRef.current = startVideoExclusive;

  return {
    videoSession,
    pauseVideo,
    resumeVideo,
    retryVideoChapter,
    stopVideo,
    startVideoRef,
    restoreVideoSessionRef,
    pauseCourseOnLeaveRef,
  };
}
