import React, { useCallback, useEffect, useState } from 'react';
import { MSG } from '../../../shared/ipc/types';
import {
  getRunDetail,
  listRuns,
  runStats,
  type SkillRunRecord,
  type SkillRunStats,
} from '../../../shared/skills/runs-view';

export interface SkillRunsProps {
  skillId: string;
}

type FilterMode = 'all' | 'manual' | 'agent' | 'schedule';

function fmtDuration(ms?: number): string {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

async function fetchRunsIpc(skillId: string): Promise<SkillRunRecord[]> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: MSG.RUNS_LIST,
        payload: { skillId, limit: 200 },
      })) as { ok?: boolean; runs?: SkillRunRecord[] };
      if (res?.ok && Array.isArray(res.runs)) return res.runs;
    } catch {
      /* fallback to IDB directly */
    }
  }
  return listRuns({ skillId, limit: 200 });
}

async function fetchRunDetailIpc(runId: string): Promise<{ run: SkillRunRecord | null; traces: unknown[] }> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: MSG.RUN_DETAIL,
        payload: { runId },
      })) as { ok?: boolean; run?: SkillRunRecord | null; traces?: unknown[] };
      if (res?.ok) return { run: res.run ?? null, traces: res.traces ?? [] };
    } catch {
      /* fallback */
    }
  }
  return getRunDetail(runId);
}

export const SkillRuns: React.FC<SkillRunsProps> = ({ skillId }) => {
  const [runs, setRuns] = useState<SkillRunRecord[]>([]);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ run: SkillRunRecord | null; traces: unknown[] } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await fetchRunsIpc(skillId);
      setRuns(all);
    } finally {
      setLoading(false);
    }
  }, [skillId]);

  useEffect(() => {
    setSelectedId(null);
    setDetail(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void fetchRunDetailIpc(selectedId).then(setDetail);
  }, [selectedId]);

  const filtered = runs.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'schedule') return r.trigger === 'schedule';
    if (filter === 'agent') return r.trigger === 'agent';
    return r.trigger !== 'schedule' && r.trigger !== 'agent';
  });

  const stats: SkillRunStats = runStats(runs);

  return (
    <div className="skill-runs-panel" data-testid="skill-runs-panel">
      <div className="skill-runs-stats" data-testid="skill-runs-stats" style={{ display: 'flex', gap: 18, fontSize: 13, marginBottom: 12 }}>
        <span>
          <strong>{stats.count}</strong> runs
        </span>
        <span>
          <strong>{(stats.successRate * 100).toFixed(1)}%</strong> success
        </span>
        <span>
          Median <code className="mono">{fmtDuration(stats.medianMs)}</code>
        </span>
        {stats.failed > 0 && (
          <span style={{ color: '#b91c1c' }}>
            <strong>{stats.failed}</strong> failed
          </span>
        )}
      </div>

      <div className="skills-seg" style={{ marginBottom: 12 }} role="tablist">
        {(
          [
            ['all', 'All'],
            ['manual', 'Manual'],
            ['agent', 'Agent'],
            ['schedule', 'Scheduled'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`skills-seg-btn${filter === k ? ' on' : ''}`}
            data-testid={`skill-runs-filter-${k}`}
            onClick={() => setFilter(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="skill-field-hint">Loading runs…</p>
      ) : filtered.length === 0 ? (
        <p className="skill-field-hint" data-testid="skill-runs-empty">
          No recorded runs yet for this skill.
        </p>
      ) : (
        <table className="skill-runs-table" data-testid="skill-runs-table" style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-subtle)' }}>
              <th>Status</th>
              <th>Trigger</th>
              <th>Version</th>
              <th>Duration</th>
              <th>Started</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr
                key={r.id}
                data-testid={`skill-run-row-${r.id}`}
                onClick={() => setSelectedId(r.id)}
                style={{
                  cursor: 'pointer',
                  background: selectedId === r.id ? 'var(--bg-subtle, rgba(0,0,0,0.04))' : undefined,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <td style={{ padding: '6px 4px' }}>
                  <span className={`run-dot run-dot--${r.status}`} /> {r.status}
                </td>
                <td>{r.trigger}</td>
                <td style={{ fontFamily: 'monospace' }}>v{r.version ?? 1}</td>
                <td style={{ fontFamily: 'monospace' }}>{fmtDuration(r.durationMs)}</td>
                <td style={{ fontFamily: 'monospace' }}>{new Date(r.startedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {detail?.run && (
        <div
          className="skill-run-detail"
          data-testid="skill-run-detail"
          style={{
            marginTop: 14,
            padding: 12,
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong>
              Run {detail.run.status} ({detail.run.trigger}) · v{detail.run.version ?? 1}
            </strong>
            <button type="button" className="secondary-btn" onClick={() => setSelectedId(null)}>
              Close
            </button>
          </div>
          {detail.run.error && (
            <div className="skills-banner skills-banner--error" data-testid="skill-run-detail-error" style={{ marginBottom: 8 }}>
              {detail.run.error}
            </div>
          )}
          {detail.run.inputs && (
            <div style={{ fontSize: 12, marginBottom: 6 }}>
              <strong>Inputs:</strong> <code>{JSON.stringify(detail.run.inputs)}</code>
            </div>
          )}
          {detail.run.outputPreview && (
            <pre
              data-testid="skill-run-detail-preview"
              style={{ fontSize: 12, maxHeight: 140, overflow: 'auto', whiteSpace: 'pre-wrap', margin: '6px 0' }}
            >
              {detail.run.outputPreview}
            </pre>
          )}
          {detail.run.usage && (
            <div style={{ fontSize: 12, color: 'var(--fg-secondary)' }}>
              Tool calls: {detail.run.usage.toolCalls ?? 0}
              {detail.run.usage.inTokens ? ` · Tokens in/out: ${detail.run.usage.inTokens}/${detail.run.usage.outTokens ?? 0}` : ''}
            </div>
          )}
          <div data-testid="skill-run-detail-traces" style={{ fontSize: 12, marginTop: 8 }}>
            <strong>Trace steps ({detail.traces.length}):</strong>{' '}
            {detail.traces.length === 0 ? 'None recorded.' : `${detail.traces.length} trace step(s)`}
          </div>
        </div>
      )}
    </div>
  );
};
