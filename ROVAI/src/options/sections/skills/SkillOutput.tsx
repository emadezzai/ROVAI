import React from 'react';
import {
  ColumnTypeSchema,
  toJsonSchema,
  validateOutputDef,
  type OutputColumn,
  type SkillOutputDef,
} from '../../../shared/skills/output';

export interface SkillOutputProps {
  output: SkillOutputDef;
  disabled?: boolean;
  error?: string;
  onChange: (next: SkillOutputDef) => void;
}

const FORMATS: Array<{ value: SkillOutputDef['format']; label: string }> = [
  { value: 'text', label: 'Plain text' },
  { value: 'table', label: 'Table' },
  { value: 'json', label: 'JSON object' },
];

export const SkillOutput: React.FC<SkillOutputProps> = ({
  output,
  disabled = false,
  error,
  onChange,
}) => {
  const inlineError = error || (output.format !== 'text' ? validateOutputDef(output) : null);

  const addColumn = () => {
    if (disabled || output.columns.length >= 20) return;
    const next: OutputColumn = {
      name: `col_${output.columns.length + 1}`,
      type: 'text',
      required: false,
      description: '',
    };
    onChange({ ...output, columns: [...output.columns, next] });
  };

  const updateCol = (idx: number, patch: Partial<OutputColumn>) => {
    const copy = [...output.columns];
    copy[idx] = { ...copy[idx], ...patch };
    onChange({ ...output, columns: copy });
  };

  const removeCol = (idx: number) => {
    onChange({ ...output, columns: output.columns.filter((_, i) => i !== idx) });
  };

  return (
    <div className="skill-field skill-output-editor" data-testid="skill-output-section">
      <div className="skill-conn-head">
        <span>Structured output</span>
        <div className="skills-seg" role="radiogroup" aria-label="Output format">
          {FORMATS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={output.format === f.value}
              disabled={disabled}
              data-testid={`skill-output-format-${f.value}`}
              className={`skills-seg-btn${output.format === f.value ? ' on' : ''}`}
              onClick={() => onChange({ ...output, format: f.value })}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {inlineError && (
        <div className="skills-banner skills-banner--error" role="alert" data-testid="skill-output-error">
          {inlineError}
        </div>
      )}

      {output.format !== 'text' && (
        <>
          <div className="skill-output-cols">
            {output.columns.map((col, idx) => (
              <div key={idx} className="skill-output-col-row" data-testid={`skill-output-col-${idx}`}>
                <input
                  aria-label={`Column ${idx + 1} name`}
                  data-testid={`skill-output-col-name-${idx}`}
                  disabled={disabled}
                  value={col.name}
                  placeholder="column_name"
                  onChange={(e) => updateCol(idx, { name: e.target.value })}
                />
                <select
                  aria-label={`Column ${idx + 1} type`}
                  data-testid={`skill-output-col-type-${idx}`}
                  disabled={disabled}
                  value={col.type}
                  onChange={(e) => updateCol(idx, { type: ColumnTypeSchema.parse(e.target.value) })}
                >
                  <option value="text">text</option>
                  <option value="number">number</option>
                  <option value="enum">enum</option>
                  <option value="bool">bool</option>
                  <option value="link">link</option>
                  <option value="date">date</option>
                </select>
                <label className="skill-check">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={col.required}
                    onChange={(e) => updateCol(idx, { required: e.target.checked })}
                  />
                  <span>req</span>
                </label>
                {col.type === 'enum' && (
                  <input
                    aria-label={`Column ${idx + 1} enum options`}
                    disabled={disabled}
                    value={(col.options ?? []).join(', ')}
                    placeholder="opt1, opt2"
                    onChange={(e) =>
                      updateCol(idx, {
                        options: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                )}
                {!disabled && (
                  <button
                    type="button"
                    className="skill-site-del"
                    aria-label={`Remove column ${col.name || idx + 1}`}
                    onClick={() => removeCol(idx)}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>

          {!disabled && (
            <button
              type="button"
              className="secondary-btn"
              data-testid="skill-output-add-col"
              onClick={addColumn}
            >
              + Add column
            </button>
          )}

          <details className="skill-output-schema-details">
            <summary>JSON Schema preview</summary>
            <pre className="skills-preview-code" data-testid="skill-output-schema-preview">
              {JSON.stringify(toJsonSchema(output), null, 2)}
            </pre>
          </details>
        </>
      )}
    </div>
  );
};
