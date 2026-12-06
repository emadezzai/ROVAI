import React, { useCallback, useEffect, useState } from 'react';
import { MSG } from '../../../shared/ipc/types';
import {
  compareVersions,
  ensureInitialVersion,
  listVersions,
  restoreVersion,
  type SkillVersionRecord,
  type VersionCompareResult,
} from '../../../shared/skills/versions';
import type { Skill } from '../../../shared/skills/schema';

export interface SkillVersionsProps {
  skill: Skill;
  onRestored?: (restored: Skill) => void;
}

async function fetchVersionsIpc(skill: Skill): Promise<SkillVersionRecord[]> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: MSG.VERSIONS_LIST,
        payload: { skillId: skill.id },
      })) as { ok?: boolean; versions?: SkillVersionRecord[] };
      if (res?.ok && Array.isArray(res.versions)) return res.versions;
    } catch {
      /* fallback */
    }
  }
  const existing = await listVersions(skill.id);
  return existing.length > 0 ? existing : ensureInitialVersion(skill);
}

async function restoreVersionIpc(skillId: string, version: number): Promise<Skill | null> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: MSG.VERSION_RESTORE,
        payload: { skillId, version },
      })) as { ok?: boolean; skill?: Skill | null };
      if (res?.ok && res.skill) return res.skill;
    } catch {
      /* fallback */
    }
  }
  return restoreVersion(skillId, version);
}

export const SkillVersions: React.FC<SkillVersionsProps> = ({ skill, onRestored }) => {
  const [versions, setVersions] = useState<SkillVersionRecord[]>([]);
  const [fromVer, setFromVer] = useState<number>(0);
  const [toVer, setToVer] = useState<number>(0);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    const list = await fetchVersionsIpc(skill);
    setVersions(list);
    if (list.length >= 2) {
      setToVer(list[0].version);
      setFromVer(list[1].version);
    } else if (list.length === 1) {
      setToVer(list[0].version);
      setFromVer(list[0].version);
    }
  }, [skill]);

  useEffect(() => {
    void load();
  }, [load]);

  const a = versions.find((v) => v.version === fromVer) ?? null;
  const b = versions.find((v) => v.version === toVer) ?? null;
  const cmp: VersionCompareResult | null = a && b ? compareVersions(a, b) : null;

  const handleRestore = async (ver: number) => {
    setRestoring(true);
    try {
      const next = await restoreVersionIpc(skill.id, ver);
      if (next) {
        onRestored?.(next);
        await load();
      }
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="skill-versions-panel" data-testid="skill-versions-panel">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <label>Compare</label>
        <select
          className="options-select"
          data-testid="version-from-select"
          value={fromVer}
          onChange={(e) => setFromVer(Number(e.target.value))}
          style={{ width: 110 }}
        >
          {versions.map((v) => (
            <option key={v.id} value={v.version}>
              v{v.version}
            </option>
          ))}
        </select>
        <span>→</span>
        <select
          className="options-select"
          data-testid="version-to-select"
          value={toVer}
          onChange={(e) => setToVer(Number(e.target.value))}
          style={{ width: 110 }}
        >
          {versions.map((v) => (
            <option key={v.id} value={v.version}>
              v{v.version}
            </option>
          ))}
        </select>
      </div>

      {cmp && (
        <div className="skill-version-compare" data-testid="skill-version-compare" style={{ marginBottom: 14, fontSize: 12 }}>
          {cmp.fieldDiffs.length === 0 && cmp.stepDiffs.every((s) => s.status === 'same') && cmp.fileDiffs.every((f) => f.status === 'same') ? (
            <p className="skill-field-hint">No differences between v{cmp.fromVersion} and v{cmp.toVersion}.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th>Field / Item</th>
                  <th>v{cmp.fromVersion}</th>
                  <th>v{cmp.toVersion}</th>
                </tr>
              </thead>
              <tbody>
                {cmp.fieldDiffs.map((fd) => (
                  <tr key={fd.field} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td><code>{fd.field}</code></td>
                    <td style={{ color: '#b91c1c' }}>{fd.before.slice(0, 120)}</td>
                    <td style={{ color: '#15803d' }}>{fd.after.slice(0, 120)}</td>
                  </tr>
                ))}
                {cmp.stepDiffs
                  .filter((sd) => sd.status !== 'same')
                  .map((sd) => (
                    <tr key={`step-${sd.index}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td>step[{sd.index}] ({sd.status})</td>
                      <td style={{ color: '#b91c1c' }}>{sd.before ?? '—'}</td>
                      <td style={{ color: '#15803d' }}>{sd.after ?? '—'}</td>
                    </tr>
                  ))}
                {cmp.fileDiffs
                  .filter((ff) => ff.status !== 'same')
                  .map((ff) => (
                    <tr key={`file-${ff.path}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td>file:{ff.path}</td>
                      <td colSpan={2}>{ff.status}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div data-testid="skill-versions-list" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {versions.map((v) => (
          <div
            key={v.id}
            data-testid={`skill-version-row-${v.version}`}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 10px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 8,
            }}
          >
            <div>
              <strong style={{ fontFamily: 'monospace' }}>v{v.version}</strong>{' '}
              <span className="skills-slug-tag">{v.source}</span> ·{' '}
              <span style={{ fontSize: 13 }}>{v.summary}</span>
              <div style={{ fontSize: 11, color: 'var(--fg-secondary)', fontFamily: 'monospace' }}>
                {new Date(v.createdAt).toLocaleString()}
              </div>
            </div>
            {versions[0]?.version !== v.version && (
              <button
                type="button"
                className="secondary-btn"
                disabled={restoring}
                data-testid={`skill-version-restore-${v.version}`}
                onClick={() => void handleRestore(v.version)}
              >
                Restore v{v.version}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
