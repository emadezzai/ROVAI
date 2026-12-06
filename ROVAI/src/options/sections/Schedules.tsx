import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MSG } from '../../shared/ipc/types';
import { listSkills, type Skill } from '../../shared/skills/registry';
import {
  formatRecurrence,
  localTimeZone,
  MIN_INTERVAL_MINUTES,
  nextRuns,
  type RecurrenceSpec,
} from '../../shared/schedules/recurrence';

export interface ScheduleViewRecord {
  id: string;
  name?: string;
  skillId?: string;
  skillSlug?: string;
  prompt: string;
  inputs?: Record<string, string>;
  recurrence?: RecurrenceSpec;
  interval?: 'hourly' | 'daily' | 'weekly';
  tz?: string;
  target?: 'background' | 'activeTab' | 'matchingTab';
  notify?: { inbox: boolean; system: boolean; onlyOnChange: boolean };
  enabled: boolean;
  createdAt: number;
  lastRunAt?: number;
  nextRunAt?: number;
  failStreak?: number;
  pausedReason?: string;
}

const TZ_CHOICES = [
  localTimeZone(),
  'UTC',
  'Africa/Cairo',
  'Europe/Berlin',
  'America/New_York',
  'Asia/Tokyo',
].filter((v, i, arr) => v && arr.indexOf(v) === i);

const WEEKDAY_LABELS = [
  [0, 'Sun'],
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
] as const;

async function sendIpc<T = Record<string, unknown>>(type: string, payload?: unknown): Promise<T> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false, error: 'chrome.runtime unavailable' } as unknown as T;
  }
  return (await chrome.runtime.sendMessage({ type, payload })) as T;
}

function fmtTime(ts?: number, tz?: string): string {
  if (!ts) return 'never';
  try {
    return new Date(ts).toLocaleString(undefined, tz ? { timeZone: tz } : undefined);
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export const Schedules: React.FC = () => {
  const [schedules, setSchedules] = useState<ScheduleViewRecord[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [mode, setMode] = useState<'skill' | 'prompt'>('skill');
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [recKind, setRecKind] = useState<'interval' | 'daily' | 'weekdays' | 'weekly'>('weekdays');
  const [intervalMin, setIntervalMin] = useState('60');
  const [atTime, setAtTime] = useState('08:30');
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [tz, setTz] = useState(localTimeZone());
  const [target, setTarget] = useState<'background' | 'activeTab' | 'matchingTab'>('background');
  const [notifyInbox, setNotifyInbox] = useState(true);
  const [notifySystem, setNotifySystem] = useState(true);
  const [onlyOnChange, setOnlyOnChange] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [res, allSkills] = await Promise.all([
      sendIpc<{ ok: boolean; tasks?: ScheduleViewRecord[] }>(MSG.LIST_SCHEDULED_TASKS),
      listSkills().catch(() => [] as Skill[]),
    ]);
    if (res?.ok && Array.isArray(res.tasks)) setSchedules(res.tasks);
    setSkills(allSkills);
    if (!selectedSkillId && allSkills[0]) setSelectedSkillId(allSkills[0].id);
  }, [selectedSkillId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === selectedSkillId) ?? null,
    [skills, selectedSkillId],
  );

  const parsedMinutes = Number(intervalMin);
  const intervalTooSmall =
    recKind === 'interval' && (!Number.isFinite(parsedMinutes) || parsedMinutes < MIN_INTERVAL_MINUTES);

  const draftRecurrence = useMemo<RecurrenceSpec>(() => {
    if (recKind === 'interval') return { kind: 'interval', minutes: Math.max(MIN_INTERVAL_MINUTES, parsedMinutes || 60) };
    if (recKind === 'daily') return { kind: 'daily', at: atTime || '09:00' };
    if (recKind === 'weekdays') return { kind: 'weekdays', at: atTime || '08:30' };
    return { kind: 'weekly', days: days.length ? days : [1], at: atTime || '09:00' };
  }, [recKind, parsedMinutes, atTime, days]);

  const previewRuns = useMemo(() => {
    if (intervalTooSmall) return [];
    return nextRuns(draftRecurrence, tz, Date.now(), 3);
  }, [draftRecurrence, tz, intervalTooSmall]);

  const handleCreate = async () => {
    setError(null);
    setStatusMsg(null);
    if (intervalTooSmall) {
      setError(`Interval must be at least ${MIN_INTERVAL_MINUTES} minutes.`);
      return;
    }
    if (mode === 'prompt' && !prompt.trim()) {
      setError('Prompt is required.');
      return;
    }
    if (mode === 'skill' && !selectedSkill) {
      setError('Pick a skill to schedule.');
      return;
    }

    setBusy('add');
    try {
      const res = await sendIpc<{ id?: string; error?: string }>(MSG.SCHEDULE_TASK, {
        skillId: mode === 'skill' ? selectedSkill?.id : undefined,
        skillSlug: mode === 'skill' ? selectedSkill?.slug : undefined,
        name: mode === 'skill' ? selectedSkill?.name : undefined,
        prompt: mode === 'prompt' ? prompt.trim() : `Run /${selectedSkill?.slug}`,
        inputs: mode === 'skill' ? inputs : undefined,
        recurrence: draftRecurrence,
        tz,
        target,
        notify: { inbox: notifyInbox, system: notifySystem, onlyOnChange },
      });
      if (res?.id) {
        setPrompt('');
        setStatusMsg('Schedule saved.');
        await refresh();
      } else {
        setError(res?.error || 'Could not save schedule.');
      }
    } finally {
      setBusy(null);
    }
  };

  const toggleEnabled = async (t: ScheduleViewRecord) => {
    await sendIpc(MSG.SET_SCHEDULED_TASK_ENABLED, { id: t.id, enabled: !t.enabled });
    await refresh();
  };

  const runNow = async (t: ScheduleViewRecord) => {
    setBusy(t.id);
    try {
      const res = await sendIpc<{ ok?: boolean; error?: string }>(MSG.RUN_SCHEDULED_TASK, { id: t.id });
      setStatusMsg(res?.ok ? 'Run started — open Sidecar Results for live status.' : res?.error || 'Failed to start run.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (t: ScheduleViewRecord) => {
    await sendIpc(MSG.CANCEL_SCHEDULED_TASK, { id: t.id });
    setSchedules((prev) => prev.filter((x) => x.id !== t.id));
  };

  const pausedItems = schedules.filter((s) => s.pausedReason);

  return (
    <div className="options-section" data-testid="section-schedules">
      <h2 className="section-title">Schedules</h2>
      <p className="section-subtitle">
        Run skills or agent prompts on a calendar schedule while Chrome is open. Write actions always wait for approval.
      </p>

      {pausedItems.length > 0 && (
        <div className="skills-banner skills-banner--warn" role="alert" data-testid="schedules-paused-banner">
          {pausedItems.length} schedule(s) auto-paused after repeated failures. Fix and re-enable below.
        </div>
      )}

      {statusMsg && (
        <div className="skills-banner skills-banner--info" role="status">
          {statusMsg}
        </div>
      )}

      <div className="settings-card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 12px' }}>New schedule</h3>

        <div className="skills-seg" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`skills-seg-btn${mode === 'skill' ? ' on' : ''}`}
            data-testid="schedule-mode-skill"
            onClick={() => setMode('skill')}
          >
            Skill
          </button>
          <button
            type="button"
            className={`skills-seg-btn${mode === 'prompt' ? ' on' : ''}`}
            data-testid="schedule-mode-prompt"
            onClick={() => setMode('prompt')}
          >
            Prompt
          </button>
        </div>

        {mode === 'skill' ? (
          <div className="skill-field" style={{ marginBottom: 12 }}>
            <label htmlFor="sched-skill-select">Skill</label>
            <select
              id="sched-skill-select"
              data-testid="schedule-skill-select"
              className="options-select"
              value={selectedSkillId}
              onChange={(e) => setSelectedSkillId(e.target.value)}
            >
              {skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (/{s.slug})
                </option>
              ))}
            </select>
            {selectedSkill?.args?.map((arg) => (
              <div key={arg.name} style={{ marginTop: 8 }}>
                <label>{arg.label || arg.name}{arg.required ? ' *' : ''}</label>
                <input
                  type="text"
                  className="options-input"
                  value={inputs[arg.name] ?? ''}
                  onChange={(e) => setInputs((p) => ({ ...p, [arg.name]: e.target.value }))}
                  placeholder={arg.label || arg.name}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="skill-field" style={{ marginBottom: 12 }}>
            <label htmlFor="sched-prompt">Agent prompt</label>
            <textarea
              id="sched-prompt"
              data-testid="schedule-prompt-input"
              className="options-input"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Summarize unread alerts on dashboards…"
            />
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
          <select
            className="options-select"
            data-testid="schedule-recurrence-kind"
            value={recKind}
            onChange={(e) => setRecKind(e.target.value as typeof recKind)}
            style={{ width: 170 }}
          >
            <option value="weekdays">Weekdays (Mon–Fri)</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="interval">Every N minutes</option>
          </select>

          {recKind === 'interval' ? (
            <input
              type="number"
              className="options-input"
              data-testid="schedule-interval-minutes"
              value={intervalMin}
              onChange={(e) => setIntervalMin(e.target.value)}
              style={{ width: 110 }}
              min={1}
              aria-label="Interval minutes"
            />
          ) : (
            <input
              type="time"
              className="options-input"
              data-testid="schedule-time-input"
              value={atTime}
              onChange={(e) => setAtTime(e.target.value)}
              style={{ width: 130 }}
              aria-label="Run time"
            />
          )}

          <select
            className="options-select"
            data-testid="schedule-tz-select"
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            style={{ width: 190 }}
          >
            {TZ_CHOICES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>

          <select
            className="options-select"
            data-testid="schedule-target-select"
            value={target}
            onChange={(e) => setTarget(e.target.value as typeof target)}
            style={{ width: 170 }}
          >
            <option value="background">Background window</option>
            <option value="matchingTab">Matching open tab</option>
            <option value="activeTab">Active tab</option>
          </select>
        </div>

        {recKind === 'weekly' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            {WEEKDAY_LABELS.map(([num, lbl]) => (
              <label key={num} className="skill-check">
                <input
                  type="checkbox"
                  checked={days.includes(num)}
                  onChange={() =>
                    setDays((prev) => (prev.includes(num) ? prev.filter((d) => d !== num) : [...prev, num].sort()))
                  }
                />
                <span>{lbl}</span>
              </label>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
          <label className="skill-check">
            <input type="checkbox" checked={notifyInbox} onChange={(e) => setNotifyInbox(e.target.checked)} />
            <span>Results inbox</span>
          </label>
          <label className="skill-check">
            <input type="checkbox" checked={notifySystem} onChange={(e) => setNotifySystem(e.target.checked)} />
            <span>Desktop notification</span>
          </label>
          <label className="skill-check">
            <input type="checkbox" checked={onlyOnChange} onChange={(e) => setOnlyOnChange(e.target.checked)} />
            <span>Notify only on change</span>
          </label>
        </div>

        {(error || intervalTooSmall) && (
          <div className="skills-banner skills-banner--error" role="alert" data-testid="schedule-error" style={{ marginBottom: 10 }}>
            {error || `Interval must be at least ${MIN_INTERVAL_MINUTES} minutes.`}
          </div>
        )}

        {previewRuns.length > 0 && (
          <div className="skill-review-meta" data-testid="schedule-next-runs" style={{ marginBottom: 12 }}>
            <strong>Next 3 runs:</strong>{' '}
            {previewRuns.map((ts) => fmtTime(ts, tz)).join(' · ')}
          </div>
        )}

        <button
          type="button"
          className="primary-btn"
          data-testid="schedule-save-btn"
          disabled={busy === 'add' || intervalTooSmall}
          onClick={handleCreate}
        >
          {busy === 'add' ? 'Saving…' : 'Create schedule'}
        </button>
      </div>

      <div className="settings-card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 12px' }}>Scheduled runs ({schedules.length})</h3>
        {schedules.length === 0 ? (
          <p className="skill-field-hint" data-testid="schedules-empty">
            No schedules yet. Create one above to run skills automatically.
          </p>
        ) : (
          <div data-testid="schedules-list" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {schedules.map((t) => (
              <div
                key={t.id}
                data-testid={`schedule-row-${t.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {t.name || t.prompt}{' '}
                    {t.skillSlug && <code style={{ fontSize: 12 }}>/{t.skillSlug}</code>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--fg-secondary)' }}>
                    {t.recurrence ? formatRecurrence(t.recurrence, t.tz || 'UTC') : t.interval} · Next: {fmtTime(t.nextRunAt, t.tz)} · Last: {fmtTime(t.lastRunAt, t.tz)}
                  </div>
                  {t.pausedReason && (
                    <div style={{ fontSize: 12, color: '#b45309' }}>{t.pausedReason}</div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void toggleEnabled(t)}
                  >
                    {t.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={busy === t.id}
                    onClick={() => void runNow(t)}
                  >
                    Run now
                  </button>
                  <button type="button" className="secondary-btn" onClick={() => void remove(t)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
