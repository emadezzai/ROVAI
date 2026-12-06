import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';
import type { Skill } from '../../shared/skills/schema';
import type { TurnSkillAttribution } from '../state/types';

export interface SkillAttributionProps {
  attribution?: TurnSkillAttribution;
  skills?: Skill[];
  disabled?: boolean;
  onChangeSkill?: (skill: Skill | null) => void;
}

export const SkillAttribution: React.FC<SkillAttributionProps> = ({
  attribution,
  skills = [],
  disabled = false,
  onChangeSkill,
}) => {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    if (!attribution) return [];
    const eligible = skills.filter(
      (s) => s.enabled && s.invocation !== 'user' && s.slug !== attribution.slug,
    );
    const items: Array<{ key: string; skill: Skill | null; title: string; subtitle: string; current?: boolean }> = [
      {
        key: `current:${attribution.slug}`,
        skill: skills.find((s) => s.slug === attribution.slug) ?? null,
        title: attribution.name,
        subtitle: attribution.reason
          ? `Chosen by the agent · ${attribution.reason}`
          : 'Chosen by the agent',
        current: true,
      },
      ...eligible.slice(0, 4).map((s) => ({
        key: s.id,
        skill: s,
        title: s.name,
        subtitle: s.description || `/${s.slug}`,
      })),
      {
        key: 'none',
        skill: null,
        title: 'No skill',
        subtitle: 'Answer with the default assistant',
      },
    ];
    return items;
  }, [attribution, skills]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (options.length ? (i + 1) % options.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (options.length ? (i - 1 + options.length) % options.length : 0));
      } else if (e.key === 'Enter' && options[activeIdx]) {
        e.preventDefault();
        const picked = options[activeIdx];
        setOpen(false);
        if (!picked.current) onChangeSkill?.(picked.skill);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, options, activeIdx, onChangeSkill]);

  if (!attribution) return null;

  if (attribution.status === 'unavailable') {
    return (
      <div className="skill-attrib-wrap" ref={rootRef}>
        <div className="skill-attrib-line" data-testid="skill-attribution">
          <SkillIcon k="slash" size={12} className="skill-attrib-icon" />
          <span>Using skill</span>
          <span className="skill-attrib-name">{attribution.name}</span>
        </div>
        <div className="skill-unavailable-banner" role="alert" data-testid="skill-unavailable-banner">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <div>
            <strong>Skill no longer available.</strong> It was deleted or disabled during this turn. The answer below uses the default assistant.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="skill-attrib-wrap" ref={rootRef}>
      <div className="skill-attrib-line" data-testid="skill-attribution">
        <SkillIcon k="slash" size={12} className="skill-attrib-icon" />
        <span>Using skill</span>
        <span className="skill-attrib-name">{attribution.name}</span>
        {onChangeSkill && !disabled && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="skill-attrib-change"
              data-testid="skill-change-btn"
              aria-expanded={open}
              onClick={() => {
                setActiveIdx(0);
                setOpen((v) => !v);
              }}
            >
              Change
            </button>
          </>
        )}
      </div>

      {open && (
        <div className="skill-override-menu" role="menu" aria-label="Run this turn again with" data-testid="skill-override-menu">
          <div className="skill-override-head">Run this turn again with</div>
          {options.map((opt, idx) => (
            <button
              key={opt.key}
              type="button"
              role="menuitem"
              data-testid={opt.key === 'none' ? 'skill-change-none' : `skill-change-opt-${opt.key}`}
              className={`skill-override-item${idx === activeIdx ? ' active' : ''}${opt.current ? ' selected' : ''}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => {
                setOpen(false);
                if (!opt.current) onChangeSkill?.(opt.skill);
              }}
            >
              <span className="skill-override-glyph" aria-hidden="true">
                {opt.current ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : opt.skill === null ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                ) : (
                  <SkillIcon k="slash" size={14} />
                )}
              </span>
              <span className="skill-override-text">
                <span className="skill-override-title">{opt.title}</span>
                <span className="skill-override-sub">{opt.subtitle}</span>
              </span>
            </button>
          ))}
          <div className="skill-override-foot">
            <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> select</span>
            <span><kbd className="kbd">↵</kbd> rerun</span>
            <span><kbd className="kbd">esc</kbd> close</span>
          </div>
        </div>
      )}
    </div>
  );
};
