import React, { useEffect, useState } from 'react';
import { SKILL_LIMITS } from '../../../shared/skills/limits';
import type { SkillInvocation, SkillSurfaceContext, SkillSurfaces } from '../../../shared/skills/schema';

export interface SkillSurfacesProps {
  surfaces: SkillSurfaces;
  invocation: SkillInvocation;
  disabled?: boolean;
  inlineUsedCount: number;
  ntpUsedCount: number;
  error?: string;
  onChange: (next: SkillSurfaces) => void;
}

const CONTEXT_OPTIONS: Array<{ value: SkillSurfaceContext; label: string }> = [
  { value: 'selection', label: 'Selected text' },
  { value: 'link', label: 'Links' },
  { value: 'image', label: 'Images' },
  { value: 'page', label: 'Page' },
];

export const SkillSurfacesEditor: React.FC<SkillSurfacesProps> = ({
  surfaces,
  invocation,
  disabled = false,
  inlineUsedCount,
  ntpUsedCount,
  error,
  onChange,
}) => {
  const [slotKeys, setSlotKeys] = useState<Record<number, string>>({});
  const agentOnlyLocked = invocation === 'agent';
  const controlsDisabled = disabled || agentOnlyLocked;

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.commands?.getAll) return;
    chrome.commands
      .getAll()
      .then((cmds) => {
        const next: Record<number, string> = {};
        for (const c of cmds) {
          const m = c.name?.match(/^skill-slot-([123])$/);
          if (m && c.shortcut) {
            next[Number(m[1])] = c.shortcut;
          }
        }
        setSlotKeys(next);
      })
      .catch(() => {});
  }, []);

  const inlineAtCap = inlineUsedCount >= SKILL_LIMITS.SURFACE_INLINE_MAX;
  const ntpAtCap = ntpUsedCount >= SKILL_LIMITS.SURFACE_NTP_MAX;

  const toggleCtx = (ctx: SkillSurfaceContext) => {
    const has = surfaces.contextMenu.includes(ctx);
    const nextCtx = has
      ? surfaces.contextMenu.filter((c) => c !== ctx)
      : [...surfaces.contextMenu, ctx];
    onChange({ ...surfaces, contextMenu: nextCtx });
  };

  return (
    <div className="skill-field skill-surfaces" data-testid="skill-surfaces-section">
      <span>Launch from</span>
      {agentOnlyLocked && (
        <div className="skill-surface-locked" data-testid="skill-surfaces-locked">
          Agent-only skills cannot appear on user launch surfaces (no shortcut keys or menus). Change &ldquo;Who can run it&rdquo; above to unlock.
        </div>
      )}

      <div className="skill-surfaces-box">
        <div className="skill-surface-row">
          <span className="skill-surface-title">Right-click context menu</span>
          <div className="skill-tool-grid">
            {CONTEXT_OPTIONS.map((opt) => {
              const on = surfaces.contextMenu.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={controlsDisabled}
                  aria-pressed={on}
                  data-testid={`skill-surf-ctx-${opt.value}`}
                  className={on ? 'tool-toggle on' : 'tool-toggle'}
                  onClick={() => toggleCtx(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="skill-check">
          <input
            type="checkbox"
            data-testid="skill-surf-inline"
            checked={surfaces.inline}
            disabled={controlsDisabled}
            onChange={(e) => onChange({ ...surfaces, inline: e.target.checked })}
          />
          <span>
            Inline selection toolbar{' '}
            <span className="skill-field-hint">
              ({inlineUsedCount}/{SKILL_LIMITS.SURFACE_INLINE_MAX} pinned)
            </span>
          </span>
        </label>
        {inlineAtCap && (
          <span className="skill-field-hint" data-testid="skill-surf-inline-cap">
            Inline toolbar already has {SKILL_LIMITS.SURFACE_INLINE_MAX} skills pinned — unpin another first or saving will warn.
          </span>
        )}

        <label className="skill-check">
          <input
            type="checkbox"
            data-testid="skill-surf-ntp"
            checked={surfaces.ntp}
            disabled={controlsDisabled}
            onChange={(e) => onChange({ ...surfaces, ntp: e.target.checked })}
          />
          <span>
            New Tab page quick-launch pill{' '}
            <span className="skill-field-hint">
              ({ntpUsedCount}/{SKILL_LIMITS.SURFACE_NTP_MAX} pinned)
            </span>
          </span>
        </label>
        {ntpAtCap && (
          <span className="skill-field-hint" data-testid="skill-surf-ntp-cap">
            New Tab page already has {SKILL_LIMITS.SURFACE_NTP_MAX} skills pinned.
          </span>
        )}

        <label className="skill-check">
          <input
            type="checkbox"
            data-testid="skill-surf-omnibox"
            checked={surfaces.omnibox}
            disabled={controlsDisabled}
            onChange={(e) => onChange({ ...surfaces, omnibox: e.target.checked })}
          />
          <span>Address bar omnibox (type <code>rovai /slug</code>)</span>
        </label>

        <div className="skill-surface-slot">
          <label className="skill-field">
            <span>Global keyboard shortcut slot</span>
            <select
              data-testid="skill-surf-slot"
              disabled={controlsDisabled}
              value={surfaces.slot ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({
                  ...surfaces,
                  slot: raw ? (Number(raw) as 1 | 2 | 3) : undefined,
                });
              }}
            >
              <option value="">None</option>
              <option value="1">Slot 1 {slotKeys[1] ? `(${slotKeys[1]})` : '(no key set)'}</option>
              <option value="2">Slot 2 {slotKeys[2] ? `(${slotKeys[2]})` : '(no key set)'}</option>
              <option value="3">Slot 3 {slotKeys[3] ? `(${slotKeys[3]})` : '(no key set)'}</option>
            </select>
          </label>
          <span className="skill-field-hint" data-testid="skill-surf-slot-hint">
            {surfaces.slot && slotKeys[surfaces.slot]
              ? `Bound in Chrome: ${slotKeys[surfaces.slot]}`
              : 'Assign keys in chrome://extensions/shortcuts.'}
          </span>
        </div>

        {error && (
          <span className="skill-field-error" data-testid="skill-surfaces-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </div>
  );
};
