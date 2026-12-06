// Course study card + continuous document view (feature 005).
// Renders the "شرح الكورس الكامل" session: progress, controls, the assembled
// continuous document (hidden lesson assistant messages, ADR-1) and the
// Export-to-PDF action that reuses the existing print.html pipeline (D-12).

import { useMemo, type CSSProperties } from 'react';
import type { Message } from '../state/types';
import type { CourseSession } from '../hooks/useCourseStudy';
import { printJobKey, type PrintJob } from '../../shared/export/print-job';
import { sanitizeCourseMarkdown } from '../../shared/export/sanitize';

export function courseDocumentMarkdown(messages: Message[], sessionId: string): string {
  const tagged = messages.filter(
    (m) => m.role === 'assistant' && m.courseSessionId === sessionId && m.status === 'complete' && m.courseLessonIdx != null,
  );
  if (tagged.length > 0) {
    // One section per lesson: retries replace older copies, order = lesson order.
    const byLesson = new Map<number, string>();
    for (const m of tagged) {
      const clean = sanitizeCourseMarkdown(m.content);
      if (clean) byLesson.set(m.courseLessonIdx!, clean);
    }
    return [...byLesson.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, content]) => content)
      .join('\n\n');
  }
  return messages
    .filter((m) => m.role === 'assistant' && m.courseSessionId === sessionId && m.status === 'complete')
    .map((m) => sanitizeCourseMarkdown(m.content))
    .filter(Boolean)
    .join('\n\n');
}

const BTN: CSSProperties = {
  font: '600 12px system-ui,sans-serif',
  padding: '5px 12px',
  borderRadius: 6,
  cursor: 'pointer',
  border: '1px solid rgba(148,163,184,0.3)',
};

export function CourseDocumentView(props: {
  session: CourseSession;
  messages: Message[];
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onStop: () => void;
}) {
  const { session, messages } = props;
  const total = session.flatLessons.length;
  const current = Math.min(session.cursor + 1, total);
  const doc = useMemo(() => courseDocumentMarkdown(messages, session.sessionId), [messages, session.sessionId]);

  // Feature 006: the same card serves YouTube chapter sessions — labels switch
  // from «الدرس/الكورس» to «الفصل/الفيديو» by session.kind (D-09).
  const isVideo = session.kind === 'video';
  const unit = isVideo ? 'الفصل' : 'الدرس';
  const header = isVideo ? `▶️ شرح فيديو: ${session.courseTitle}` : `📚 شرح كورس: ${session.courseTitle}`;

  const statusLabel =
    session.status === 'running'
      ? `${unit} ${current} من ${total}`
      : session.status === 'paused'
        ? `متوقف عند ${unit} ${current} من ${total}`
        : session.status === 'lesson-error'
          ? `فشل ${unit} ${(session.errorLessonIdx ?? 0) + 1} من ${total}`
          : session.status === 'tab-lost'
            ? isVideo
              ? 'التاب اتقفل — ارجع لفيديو يوتيوب واضغط استئناف'
              : 'التاب اتقفل — ارجع لصفحة الكورس واضغط استئناف'
            : `اكتمل — ${total} ${isVideo ? 'فصل' : 'درس'}`;

  const exportPdf = async () => {
    if (typeof chrome === 'undefined' || !chrome.storage?.session || !chrome.tabs?.create) return;
    const jobId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const date = new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    const job: PrintJob = {
      title: session.courseTitle,
      locale: 'ar',
      markdown: `${session.kind === 'video' ? 'شرح الفيديو كامل' : 'شرح الكورس بالكامل'} — ${date}\n\n${session.courseUrl}\n\n---\n\n${doc}`,
    };
    try {
      await chrome.storage.session.set({ [printJobKey(jobId)]: job });
      await chrome.tabs.create({
        url: chrome.runtime.getURL(`src/export/print.html?job=${encodeURIComponent(jobId)}`),
        active: true,
      });
    } catch {
      /* storage/tabs unavailable — user can retry */
    }
  };

  return (
    <div
      dir="rtl"
      style={{
        margin: '8px 12px',
        padding: '10px 12px',
        border: '1px solid rgba(148,163,184,0.25)',
        borderRadius: 10,
        background: 'rgba(15,118,110,0.08)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ fontSize: 13 }}>{header}</strong>
        <span style={{ fontSize: 11.5, opacity: 0.8 }}>{statusLabel}</span>
      </div>

      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: 'rgba(148,163,184,0.2)',
          margin: '8px 0',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${Math.round((session.cursor / Math.max(total, 1)) * 100)}%`,
            background: '#0f766e',
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {session.status === 'running' && (
          <button type="button" style={{ ...BTN, background: '#1e293b', color: '#f1f5f9' }} onClick={props.onPause}>
            إيقاف مؤقت
          </button>
        )}
        {(session.status === 'paused' || session.status === 'tab-lost') && (
          <button type="button" style={{ ...BTN, background: '#0f766e', color: '#fff' }} onClick={props.onResume}>
            استئناف من {unit} {current}
          </button>
        )}
        {session.status === 'lesson-error' && (
          <button type="button" style={{ ...BTN, background: '#b45309', color: '#fff' }} onClick={props.onRetry}>
            أعد محاولة {unit}
          </button>
        )}
        {session.status !== 'done' && (
          <button type="button" style={{ ...BTN, background: 'transparent', color: '#f87171' }} onClick={props.onStop}>
            إيقاف نهائي
          </button>
        )}
        {session.status === 'done' && doc.length > 0 && (
          <button type="button" style={{ ...BTN, background: '#0f766e', color: '#fff' }} onClick={exportPdf}>
            تصدير PDF
          </button>
        )}
      </div>

      {doc.length > 0 && (
        <details style={{ marginTop: 8 }}>
          <summary style={{ cursor: 'pointer', fontSize: 12, opacity: 0.8 }}>
            مستند الشرح المتواصل
          </summary>
          <div
            style={{
              marginTop: 6,
              maxHeight: 320,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              fontSize: 12.5,
              lineHeight: 1.7,
              padding: '8px 10px',
              borderRadius: 8,
              background: 'rgba(2,6,23,0.35)',
              border: '1px solid rgba(148,163,184,0.15)',
            }}
          >
            {doc}
          </div>
        </details>
      )}
    </div>
  );
}
