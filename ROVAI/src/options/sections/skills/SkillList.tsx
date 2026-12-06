import React from 'react';
import type { Skill, SkillInvocation } from '../../../shared/skills/schema';
import { SkillIcon } from '../../../shared/ui/icons/skill-icons';

export type SkillFilterTab = 'all' | 'builtin' | 'custom' | 'disabled' | 'pending';

export interface SkillListProps {
  skills: Skill[];
  loading: boolean;
  tab: SkillFilterTab;
  query: string;
  selectedId: string | null;
  recent: Record<string, number>;
  syncConnected?: boolean;
  onQueryChange: (q: string) => void;
  onSelect: (skill: Skill) => void;
  onNew: () => void;
  onImportClick: () => void;
  onExportZip?: (skill: Skill) => void;
  onCopySkillMd?: (skill: Skill) => void;
  onSaveToTeamFolder?: (skill: Skill) => void;
}

function whoRunsLabel(inv: SkillInvocation): string {
  if (inv === 'user') return 'you only';
  if (inv === 'agent') return 'agent only';
  return 'agent + you';
}

function formatAgo(ts?: number): string {
  if (!ts) return '—';
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60_000);
  if (min < 60) return `${Math.max(1, min)}m`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}

export const SkillList: React.FC<SkillListProps> = ({
  skills,
  loading,
  tab,
  query,
  selectedId,
  recent,
  syncConnected = false,
  onQueryChange,
  onSelect,
  onNew,
  onImportClick,
  onExportZip,
  onCopySkillMd,
  onSaveToTeamFolder,
}) => {
  const onListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (skills.length === 0) return;
    e.preventDefault();
    const cur = skills.findIndex((s) => s.id === selectedId);
    const next =
      e.key === 'ArrowDown'
        ? (cur + 1) % skills.length
        : (cur <= 0 ? skills.length - 1 : cur - 1);
    onSelect(skills[next]);
  };

  return (
    <div className="skills-list-pane">
      <div className="skills-list-search">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Filter skills"
          aria-label="Filter skills"
          data-testid="skills-filter-input"
        />
      </div>

      {loading ? (
        <div className="skills-skeleton" data-testid="skills-loading-skeleton">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skills-sk-row">
              <span className="skills-sk-box" style={{ width: 16, height: 16 }} />
              <div className="skills-sk-lines">
                <span className="skills-sk-box" style={{ width: '65%', height: 12 }} />
                <span className="skills-sk-box" style={{ width: '40%', height: 10 }} />
              </div>
            </div>
          ))}
        </div>
      ) : skills.length === 0 ? (
        <div className="skills-empty" data-testid="skills-empty-state">
          <div className="skills-empty-title">
            {tab === 'custom' && !query
              ? 'No custom skills yet'
              : tab === 'disabled' && !query
                ? 'No disabled skills'
                : 'No matching skills'}
          </div>
          {tab === 'custom' && !query && (
            <div className="skills-empty-actions">
              <button type="button" className="secondary-btn" onClick={onNew}>
                New skill
              </button>
              <button type="button" className="secondary-btn" onClick={onImportClick}>
                Import
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="skills-list"
          role="listbox"
          aria-label="Skills"
          tabIndex={0}
          onKeyDown={onListKeyDown}
        >
          {skills.map((s) => {
            const active = s.id === selectedId;
            return (
              <div key={s.id} className={`skills-li-wrap${active ? ' active' : ''}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-testid={`skill-row-${s.slug}`}
                  className={`skills-li${active ? ' active' : ''}`}
                  onClick={() => onSelect(s)}
                >
                  <span className="skills-li-icon">
                    <SkillIcon k={s.icon} size={16} />
                  </span>
                  <span className="skills-li-main">
                    <span className="skills-li-title">{s.name}</span>
                    <span className="skills-li-sub">
                      {s.builtin ? 'Built-in' : 'Custom'} · {whoRunsLabel(s.invocation)}
                    </span>
                  </span>
                  <span className="skills-li-meta">{formatAgo(recent[s.slug])}</span>
                </button>
                {active && (onExportZip || onCopySkillMd) && (
                  <div className="skills-row-share">
                    {onExportZip && (
                      <button
                        type="button"
                        className="secondary-btn"
                        data-testid={`skill-export-zip-${s.slug}`}
                        onClick={() => onExportZip(s)}
                      >
                        Export .zip
                      </button>
                    )}
                    {onCopySkillMd && (
                      <button
                        type="button"
                        className="secondary-btn"
                        data-testid={`skill-copy-md-${s.slug}`}
                        onClick={() => onCopySkillMd(s)}
                      >
                        Copy SKILL.md
                      </button>
                    )}
                    {syncConnected && onSaveToTeamFolder && (
                      <button
                        type="button"
                        className="secondary-btn"
                        data-testid={`skill-save-team-${s.slug}`}
                        onClick={() => onSaveToTeamFolder(s)}
                      >
                        Save to team folder
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
