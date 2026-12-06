import React, { useState } from 'react';
import type { SkillStep } from '../../../shared/skills/schema';

export interface SkillStepsProps {
  steps: SkillStep[];
  disabled?: boolean;
  error?: string;
  onChange: (steps: SkillStep[]) => void;
  onRecord?: () => void;
  onTestRun?: () => void;
}

const STEP_TYPES: Array<{ value: SkillStep['type']; label: string }> = [
  { value: 'open', label: 'Open URL' },
  { value: 'act', label: 'Act on page' },
  { value: 'extract', label: 'Extract data' },
  { value: 'ask', label: 'Ask model' },
  { value: 'approval', label: 'Approval gate' },
  { value: 'skill', label: 'Run skill' },
];

export const SkillSteps: React.FC<SkillStepsProps> = ({
  steps,
  disabled = false,
  error,
  onChange,
  onRecord,
  onTestRun,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const addStep = () => {
    if (disabled || steps.length >= 30) return;
    const next: SkillStep = {
      id: `step-${Date.now()}-${steps.length + 1}`,
      type: 'act',
      instruction: '',
      onFail: 'stop',
    };
    onChange([...steps, next]);
  };

  const updateStep = (idx: number, patch: Partial<SkillStep>) => {
    const copy = [...steps];
    copy[idx] = { ...copy[idx], ...patch };
    onChange(copy);
  };

  const moveStep = (from: number, to: number) => {
    if (disabled || to < 0 || to >= steps.length || from === to) return;
    const copy = [...steps];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onChange(copy);
  };

  const removeStep = (idx: number) => {
    if (disabled) return;
    onChange(steps.filter((_, i) => i !== idx));
  };

  return (
    <div className="skill-field skill-steps-editor" data-testid="skill-steps-section">
      <div className="skill-conn-head">
        <span>
          Workflow steps ({steps.length}/30)
          <span className="skill-field-hint"> · ⌥↑/⌥↓ or drag to reorder</span>
        </span>
        <div className="skill-steps-actions">
          {!disabled && onRecord && (
            <button
              type="button"
              className="secondary-btn"
              data-testid="skill-steps-record-btn"
              onClick={onRecord}
            >
              Record steps
            </button>
          )}
          {onTestRun && steps.length > 0 && (
            <button
              type="button"
              className="secondary-btn"
              data-testid="skill-steps-test-btn"
              onClick={onTestRun}
            >
              Test run
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="skills-banner skills-banner--error" role="alert" data-testid="skill-steps-error">
          {error}
        </div>
      )}

      <div className="skill-steps-list">
        {steps.map((s, idx) => (
          <div
            key={s.id}
            className="skill-step-row"
            data-testid={`skill-step-row-${idx}`}
            draggable={!disabled}
            onDragStart={() => setDragIdx(idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIdx != null) moveStep(dragIdx, idx);
              setDragIdx(null);
            }}
            onKeyDown={(e) => {
              if (e.altKey && e.key === 'ArrowUp') {
                e.preventDefault();
                moveStep(idx, idx - 1);
              } else if (e.altKey && e.key === 'ArrowDown') {
                e.preventDefault();
                moveStep(idx, idx + 1);
              }
            }}
          >
            <div className="skill-step-row-top">
              <span className="skill-step-num">#{idx + 1}</span>
              <select
                aria-label={`Step ${idx + 1} type`}
                data-testid={`skill-step-type-${idx}`}
                disabled={disabled}
                value={s.type}
                onChange={(e) => updateStep(idx, { type: e.target.value as SkillStep['type'] })}
              >
                {STEP_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Step ${idx + 1} failure policy`}
                data-testid={`skill-step-onfail-${idx}`}
                disabled={disabled}
                value={s.onFail}
                onChange={(e) => updateStep(idx, { onFail: e.target.value as SkillStep['onFail'] })}
              >
                <option value="stop">On fail: stop</option>
                <option value="agent">On fail: agent retry</option>
                <option value="skip">On fail: skip</option>
              </select>
              <input
                aria-label={`Step ${idx + 1} output variable`}
                data-testid={`skill-step-output-${idx}`}
                disabled={disabled}
                value={s.output ?? ''}
                placeholder="output var (optional)"
                onChange={(e) =>
                  updateStep(idx, { output: e.target.value.trim() || undefined })
                }
              />
              {!disabled && (
                <>
                  <button
                    type="button"
                    className="secondary-btn"
                    aria-label={`Move step ${idx + 1} up`}
                    onClick={() => moveStep(idx, idx - 1)}
                    disabled={idx === 0}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    aria-label={`Move step ${idx + 1} down`}
                    onClick={() => moveStep(idx, idx + 1)}
                    disabled={idx === steps.length - 1}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="skill-site-del"
                    aria-label={`Delete step ${idx + 1}`}
                    onClick={() => removeStep(idx)}
                  >
                    ×
                  </button>
                </>
              )}
            </div>

            <input
              aria-label={`Step ${idx + 1} instruction`}
              data-testid={`skill-step-instruction-${idx}`}
              disabled={disabled}
              value={s.instruction}
              placeholder={
                s.type === 'open'
                  ? 'https://app.example.com/invoices'
                  : 'Describe what this step does (use {{var}} for outputs)'
              }
              onChange={(e) => updateStep(idx, { instruction: e.target.value })}
            />

            {s.type === 'act' && (
              <div className="skill-step-row-meta">
                <input
                  aria-label={`Step ${idx + 1} selector`}
                  disabled={disabled}
                  value={s.target?.selector ?? ''}
                  placeholder="target selector (optional)"
                  onChange={(e) =>
                    updateStep(idx, {
                      target: { ...s.target, selector: e.target.value || undefined },
                    })
                  }
                />
                <label className="skill-check">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={Boolean(s.noApproval)}
                    onChange={(e) => updateStep(idx, { noApproval: e.target.checked })}
                  />
                  <span>Skip auto-approval</span>
                </label>
              </div>
            )}
          </div>
        ))}
      </div>

      {!disabled && (
        <button
          type="button"
          className="secondary-btn"
          data-testid="skill-steps-add-btn"
          onClick={addStep}
        >
          + Add step
        </button>
      )}
    </div>
  );
};
