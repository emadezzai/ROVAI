import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MSG } from '../../shared/ipc/types';
import ResultsView, { type ResultRunItem } from './ResultsView';

interface ActiveTask {
  taskId: string;
  status: string;
  currentStep: number;
  maxSteps: number;
  activeTabId: number | null;
  activeSkill?: { slug: string; name: string } | null;
}

interface OverlayRec {
  tabId: number;
  isPaused: boolean;
  status?: string;
}

interface SchedTask {
  id: string;
  prompt: string;
  name?: string;
  skillSlug?: string;
  interval?: 'hourly' | 'daily' | 'weekly';
  enabled: boolean;
  lastRunAt?: number;
}

async function send<T = Record<string, unknown>>(type: string, payload?: unknown): Promise<T> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false } as unknown as T;
  }
  return (await chrome.runtime.sendMessage({ type, payload }).catch(() => ({ ok: false }))) as T;
}

export interface TasksPanelProps {
  open: boolean;
  locale: 'en' | 'ar';
  initialTab?: 'tasks' | 'results';
  highlightRunId?: string | null;
  onReviewRun?: (run: ResultRunItem) => void;
  onClose: () => void;
}

function fmtTime(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString();
}

/** Mission-control style panel: live agent tasks + scheduled tasks + results inbox. */
export const TasksPanel: React.FC<TasksPanelProps> = ({
  open,
  locale,
  initialTab = 'tasks',
  highlightRunId,
  onReviewRun,
  onClose,
}) => {
  const [view, setView] = useState<'tasks' | 'results'>(initialTab);
  const [tasks, setTasks] = useState<ActiveTask[]>([]);
  const [overlays, setOverlays] = useState<OverlayRec[]>([]);
  const [scheduled, setScheduled] = useState<SchedTask[]>([]);
  const [runs, setRuns] = useState<ResultRunItem[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const isAr = locale === 'ar';

  useEffect(() => {
    setView(initialTab);
  }, [initialTab]);

  const refresh = useCallback(async () => {
    const [res, sch, rRes] = await Promise.all([
      send<{ ok: boolean; tasks?: ActiveTask[]; overlays?: OverlayRec[] }>(MSG.MISSION_CONTROL_STATUS),
      send<{ ok: boolean; tasks?: SchedTask[] }>(MSG.LIST_SCHEDULED_TASKS),
      send<{ ok: boolean; runs?: ResultRunItem[] }>(MSG.RUNS_LIST, { trigger: 'schedule', limit: 50 }),
    ]);
    if (res?.ok) {
      setTasks(res.tasks || []);
      setOverlays(res.overlays || []);
    }
    if (sch?.ok) setScheduled(sch.tasks || []);
    if (rRes?.ok) setRuns(rRes.runs || []);
  }, []);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open, onClose]);

  const pauseResume = (t: ActiveTask) => {
    void send(MSG.BROWSER_TASK_PAUSE_RESUME, { taskId: t.taskId, tabId: t.activeTabId }).then(refresh);
  };

  const stop = (t: ActiveTask) => {
    void send(MSG.BROWSER_TASK_STOP, { taskId: t.taskId }).then(refresh);
  };

  const runSched = (s: SchedTask) => {
    void send(MSG.RUN_SCHEDULED_TASK, { id: s.id }).then(refresh);
  };

  const delSched = (s: SchedTask) => {
    void send(MSG.CANCEL_SCHEDULED_TASK, { id: s.id }).then(refresh);
  };

  if (!open) return null;
  const unreadCount = runs.filter((r) => r.unread).length;

  return (
    <div className="tasks-panel" ref={panelRef} role="dialog" aria-label={isAr ? 'المهام' : 'Tasks'}>
      <div className="tasks-panel-head">
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className={`task-btn${view === 'tasks' ? ' active' : ''}`}
            data-testid="tasks-tab-btn"
            onClick={() => setView('tasks')}
          >
            {isAr ? 'المهام' : 'Tasks'}
          </button>
          <button
            type="button"
            className={`task-btn${view === 'results' ? ' active' : ''}`}
            data-testid="results-tab-btn"
            onClick={() => setView('results')}
          >
            {isAr ? 'النتائج' : 'Results'}{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>
        <button className="tasks-panel-close" onClick={onClose} aria-label="Close">✕</button>
      </div>

      {view === 'results' ? (
        <ResultsView
          runs={runs}
          highlightRunId={highlightRunId}
          onReview={(run) => onReviewRun?.(run)}
          onRunNow={(scheduleId) => void send(MSG.RUN_SCHEDULED_TASK, { id: scheduleId }).then(refresh)}
          onMarkAllRead={() => void send(MSG.RUN_MARK_READ, { all: true }).then(refresh)}
        />
      ) : (
        <>
          <div className="tasks-section">
            <div className="tasks-section-title">{isAr ? 'وكلاء نشطون' : 'Active agents'}</div>
            {tasks.length === 0 && overlays.length === 0 && (
              <div className="tasks-empty">{isAr ? 'مفيش مهام شغالة دلوقتي' : 'No tasks running right now'}</div>
            )}
            {tasks.map((t) => (
              <div key={t.taskId} className="task-row">
                <div className="task-info">
                  <span className={`task-status-dot ${t.status}`} />
                  <span className="task-name" title={t.taskId}>
                    {t.taskId.length > 24 ? `${t.taskId.slice(0, 24)}…` : t.taskId}
                  </span>
                  <span className="task-meta">
                    {t.status} · {isAr ? 'خطوة' : 'step'} {t.currentStep}/{t.maxSteps}
                    {t.activeSkill ? ` · Using skill ${t.activeSkill.name}` : ''}
                  </span>
                </div>
                <div className="task-actions">
                  {(t.status === 'running' || t.status === 'paused') && (
                    <button className="task-btn" onClick={() => pauseResume(t)}>
                      {t.status === 'paused' ? (isAr ? 'استئناف' : 'Resume') : isAr ? 'إيقاف مؤقت' : 'Pause'}
                    </button>
                  )}
                  <button className="task-btn danger" onClick={() => stop(t)}>
                    {isAr ? 'إيقاف' : 'Stop'}
                  </button>
                </div>
              </div>
            ))}
            {overlays.map((o) => (
              <div key={`ov-${o.tabId}`} className="task-row">
                <div className="task-info">
                  <span className={`task-status-dot ${o.isPaused ? 'paused' : 'running'}`} />
                  <span className="task-name">
                    {isAr ? `تحكم بالتاب ${o.tabId}` : `Controlling tab ${o.tabId}`}
                  </span>
                  <span className="task-meta">{o.status || (o.isPaused ? 'paused' : 'active')}</span>
                </div>
                <div className="task-actions">
                  <button
                    className="task-btn"
                    onClick={() =>
                      void send(MSG.BROWSER_TASK_PAUSE_RESUME, { tabId: o.tabId, isPaused: !o.isPaused }).then(refresh)
                    }
                  >
                    {o.isPaused ? (isAr ? 'استئناف' : 'Resume') : isAr ? 'استلام التحكم' : 'Take control'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="tasks-section">
            <div className="tasks-section-title">{isAr ? 'مهام مجدولة' : 'Scheduled'}</div>
            {scheduled.length === 0 && (
              <div className="tasks-empty">
                {isAr ? 'مفيش مهام مجدولة — أضفها من الإعدادات' : 'None — add some in Settings → Schedules'}
              </div>
            )}
            {scheduled.map((s) => (
              <div key={s.id} className="task-row">
                <div className="task-info">
                  <span className={`task-status-dot ${s.enabled ? 'running' : 'paused'}`} />
                  <span className="task-name" title={s.prompt}>
                    {s.name || (s.prompt.length > 40 ? `${s.prompt.slice(0, 40)}…` : s.prompt)}
                  </span>
                  <span className="task-meta">
                    {s.skillSlug ? `/${s.skillSlug} · ` : ''}{s.interval || 'scheduled'}
                    {s.enabled ? '' : ` · ${isAr ? 'متوقفة' : 'disabled'}`} · {fmtTime(s.lastRunAt)}
                  </span>
                </div>
                <div className="task-actions">
                  <button className="task-btn" onClick={() => runSched(s)}>
                    {isAr ? 'تشغيل' : 'Run'}
                  </button>
                  <button className="task-btn danger" onClick={() => delSched(s)}>
                    {isAr ? 'حذف' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default TasksPanel;
