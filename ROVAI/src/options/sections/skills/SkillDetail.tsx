import React, { useMemo, useRef, useState } from 'react';
import { BROWSER_TOOLS } from '../../../shared/llm/tools';
import { SKILL_LIMITS } from '../../../shared/skills/limits';
import { SKILL_ICON_KEYS, SkillIcon } from '../../../shared/ui/icons/skill-icons';
import type { Skill } from '../../../shared/skills/schema';
import { brokenRefs } from '../../../shared/skills/files';
import { formatCatalogLine } from '../../../shared/skills/catalog';
import { Toggle } from '../../components/Toggle';
import { SkillSites } from './SkillSites';
import { SkillSurfacesEditor } from './SkillSurfaces';
import { SkillFiles } from './SkillFiles';
import { SkillConnections } from './SkillConnections';
import { SkillSteps } from './SkillSteps';
import { SkillOutput } from './SkillOutput';
import { SkillRuns } from './SkillRuns';
import { SkillVersions } from './SkillVersions';
import { INVOCATION_OPTIONS, type SkillDetailProps, type SkillDraft } from './skillDetailTypes';

export type { SkillDraft, SkillDetailProps };

export const SkillDetail: React.FC<SkillDetailProps> = ({
  draft,
  isNew,
  saving,
  saveStatus,
  saveErrorMsg,
  fieldErrors,
  inlineUsedCount = 0,
  ntpUsedCount = 0,
  fileRecords = [],
  onFilesChanged,
  onChange,
  onSave,
  onToggleEnabled,
  onDuplicate,
  onDelete,
  onRecordSteps,
  onTestRunWorkflow,
  onRestored,
}) => {
  const [subTab, setSubTab] = useState<'details' | 'files' | 'runs' | 'versions'>('details');
  const descRef = useRef<HTMLTextAreaElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const instRef = useRef<HTMLTextAreaElement>(null);
  const sitePatternRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (fieldErrors.description) descRef.current?.focus();
    else if (fieldErrors.slug) slugRef.current?.focus();
    else if (fieldErrors.name) nameRef.current?.focus();
    else if (fieldErrors.instructions) instRef.current?.focus();
    else if (fieldErrors.matches) sitePatternRef.current?.focus();
  }, [fieldErrors]);

  const skillRecord = useMemo<Skill | null>(() => {
    if (!draft) return null;
    return {
      id: draft.id || 'preview',
      slug: draft.slug || 'my-skill',
      name: draft.name || 'Untitled',
      description: draft.description,
      icon: draft.icon || 'doc-text',
      invocation: draft.invocation,
      kind: draft.kind,
      instructions: draft.instructions,
      allowedTools: draft.allowedTools,
      steps: draft.steps,
      args: [],
      matches: draft.matches,
      excludeMatches: draft.excludeMatches,
      siteOnly: draft.siteOnly,
      suggest: draft.suggest,
      surfaces: draft.surfaces,
      files: draft.files,
      requires: draft.requires,
      output: draft.output,
      reviewedCapabilities: [],
      builtin: Boolean(draft.builtin),
      enabled: true,
      scope: 'user',
      createdAt: 0,
      updatedAt: 0,
    };
  }, [draft]);

  const catalogPreview = useMemo(() => {
    if (!draft || !skillRecord) return '';
    if (draft.invocation === 'user') {
      return 'Hidden from the agent ("Only you" selected). Still runnable via /' + (draft.slug || 'slug') + '.';
    }
    return formatCatalogLine(skillRecord);
  }, [draft, skillRecord]);

  if (!draft) {
    return (
      <div className="skills-detail-empty">
        Select a skill from the list or click New skill.
      </div>
    );
  }

  const readOnlyBuiltin = Boolean(draft.builtin && !isNew && (draft.updatedAt ?? 0) === 0);
  const invMeta = INVOCATION_OPTIONS.find((o) => o.value === draft.invocation) ?? INVOCATION_OPTIONS[0];

  return (
    <div className="skills-detail-pane" data-testid="skill-detail-pane">
      <div className="skills-detail-head">
        <div className="skills-detail-title-group">
          <h3 className="skills-detail-title">{draft.name || 'New skill'}</h3>
          {draft.slug && <span className="skills-slug-tag">/{draft.slug}</span>}
        </div>
        <div className="skills-detail-actions">
          <span className="skills-save-status" aria-live="polite">
            {saving ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : ''}
          </span>
          {!isNew && (
            <Toggle
              id={`detail-toggle-${draft.id || draft.slug}`}
              checked={draft.enabled}
              onChange={onToggleEnabled}
              ariaLabel={`Enable ${draft.name}`}
            />
          )}
          {readOnlyBuiltin ? (
            <button type="button" className="secondary-btn" onClick={onDuplicate} data-testid="skill-duplicate-btn">
              Duplicate to edit
            </button>
          ) : (
            <>
              {!isNew && (
                <button type="button" className="danger-btn" onClick={onDelete} data-testid="skill-delete-btn">
                  Delete
                </button>
              )}
              <button
                type="button"
                className="primary-btn"
                disabled={saving}
                onClick={onSave}
                data-testid="skill-save-btn"
              >
                {saving ? 'Saving…' : isNew ? 'Create skill' : 'Save'}
              </button>
            </>
          )}
        </div>
      </div>

      {saveStatus === 'error' && saveErrorMsg && (
        <div className="skills-banner skills-banner--error" role="alert" data-testid="skill-save-error">
          <span>{saveErrorMsg}</span>
          <button type="button" className="secondary-btn" onClick={onSave}>
            Retry
          </button>
        </div>
      )}

      {readOnlyBuiltin && (
        <div className="skills-banner skills-banner--info" data-testid="skill-builtin-locked">
          Built-in skill fields are read-only. Click <strong>Duplicate to edit</strong> to create your own editable version.
        </div>
      )}

      <div className="skills-detail-subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'details'}
          data-testid="skill-tab-details"
          className={`skills-seg-btn${subTab === 'details' ? ' on' : ''}`}
          onClick={() => setSubTab('details')}
        >
          Details
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'files'}
          data-testid="skill-tab-files"
          className={`skills-seg-btn${subTab === 'files' ? ' on' : ''}`}
          onClick={() => setSubTab('files')}
        >
          Files ({draft.files.length})
        </button>
        {!isNew && draft.id && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'runs'}
              data-testid="skill-tab-runs"
              className={`skills-seg-btn${subTab === 'runs' ? ' on' : ''}`}
              onClick={() => setSubTab('runs')}
            >
              Runs
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'versions'}
              data-testid="skill-tab-versions"
              className={`skills-seg-btn${subTab === 'versions' ? ' on' : ''}`}
              onClick={() => setSubTab('versions')}
            >
              Versions
            </button>
          </>
        )}
      </div>

      {subTab === 'runs' && draft.id ? (
        <SkillRuns skillId={draft.id} />
      ) : subTab === 'versions' && skillRecord && draft.id ? (
        <SkillVersions skill={skillRecord} onRestored={onRestored} />
      ) : subTab === 'files' ? (
        <SkillFiles
          skillId={draft.id}
          slug={draft.slug}
          name={draft.name}
          description={draft.description}
          invocation={draft.invocation}
          instructions={draft.instructions}
          files={draft.files}
          records={fileRecords}
          disabled={readOnlyBuiltin}
          onDuplicate={onDuplicate}
          onFilesChanged={(nextFiles, nextRecords) => {
            onFilesChanged?.(nextFiles, nextRecords);
            onChange({ ...draft, files: nextFiles });
          }}
        />
      ) : (
        <div className="skill-form">
          <div className="skill-form-row">
            <label className="skill-field">
              <span>Slash name</span>
              <div className="skill-slug-input">
                <span aria-hidden="true">/</span>
                <input
                  ref={slugRef}
                  data-testid="skill-slug-input"
                  value={draft.slug}
                  disabled={readOnlyBuiltin}
                  onChange={(e) => onChange({ ...draft, slug: e.target.value.toLowerCase() })}
                  placeholder="release-notes"
                />
              </div>
              {fieldErrors.slug && <span className="skill-field-error">{fieldErrors.slug}</span>}
            </label>

            <label className="skill-field">
              <span>Display name</span>
              <input
                ref={nameRef}
                data-testid="skill-name-input"
                value={draft.name}
                disabled={readOnlyBuiltin}
                onChange={(e) => onChange({ ...draft, name: e.target.value })}
                placeholder="Release notes"
              />
              {fieldErrors.name && <span className="skill-field-error">{fieldErrors.name}</span>}
            </label>
          </div>

          <div className="skill-field">
            <span>Icon</span>
            <div className="skills-icon-picker" role="radiogroup" aria-label="Skill icon">
              {SKILL_ICON_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={readOnlyBuiltin}
                  className={`skills-icon-opt${draft.icon === key ? ' on' : ''}`}
                  aria-checked={draft.icon === key}
                  role="radio"
                  aria-label={key}
                  onClick={() => onChange({ ...draft, icon: key })}
                >
                  <SkillIcon k={key} size={15} />
                </button>
              ))}
            </div>
          </div>

          <div className="skill-field">
            <span>Who can run it</span>
            <div className="skills-seg" role="radiogroup" aria-label="Who can run it">
              {INVOCATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={draft.invocation === opt.value}
                  disabled={readOnlyBuiltin}
                  data-testid={`skill-inv-${opt.value}`}
                  className={`skills-seg-btn${draft.invocation === opt.value ? ' on' : ''}`}
                  onClick={() => onChange({ ...draft, invocation: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="skill-field-hint">{invMeta.help.replace('/slug', `/${draft.slug || 'slug'}`)}</span>
          </div>

          <label className="skill-field">
            <span>
              When to use it{' '}
              <span className="skill-field-hint">The agent reads this to decide. Say what it does and when.</span>
            </span>
            <textarea
              ref={descRef}
              data-testid="skill-desc-input"
              rows={3}
              maxLength={SKILL_LIMITS.DESCRIPTION_MAX}
              disabled={readOnlyBuiltin}
              className={fieldErrors.description ? 'invalid' : ''}
              value={draft.description}
              onChange={(e) => onChange({ ...draft, description: e.target.value })}
              placeholder="Write a changelog entry from a pull request or commit list. Use when asked for release notes."
            />
            <div className="skills-desc-meta">
              {fieldErrors.description ? (
                <span className="skill-field-error" data-testid="skill-desc-error">
                  {fieldErrors.description} Or set &ldquo;Who can run it&rdquo; to Only you.
                </span>
              ) : (
                <span />
              )}
              <span className="skills-counter">{draft.description.length} / {SKILL_LIMITS.DESCRIPTION_MAX}</span>
            </div>
          </label>

          <label className="skill-field">
            <span>Instructions</span>
            <textarea
              ref={instRef}
              data-testid="skill-instructions-input"
              rows={5}
              disabled={readOnlyBuiltin}
              value={draft.instructions}
              onChange={(e) => onChange({ ...draft, instructions: e.target.value })}
              placeholder="Added to context when this skill runs."
            />
            {fieldErrors.instructions && <span className="skill-field-error">{fieldErrors.instructions}</span>}
            {brokenRefs({ instructions: draft.instructions, files: draft.files }).length > 0 && (
              <span className="skill-field-error" data-testid="skill-broken-refs">
                Missing attached files referenced in instructions:{' '}
                {brokenRefs({ instructions: draft.instructions, files: draft.files }).join(', ')}
              </span>
            )}
          </label>

          <div className="skill-form-row">
            <label className="skill-field">
              <span>Type</span>
              <select
                data-testid="skill-kind-select"
                value={draft.kind}
                disabled={readOnlyBuiltin}
                onChange={(e) => onChange({ ...draft, kind: e.target.value as 'prompt' | 'tools' | 'workflow' })}
              >
                <option value="prompt">Prompt only</option>
                <option value="tools">Restrict tools</option>
                <option value="workflow">Workflow (steps)</option>
              </select>
            </label>
            <label className="skill-field">
              <span>
                Model <span className="skill-field-hint">optional</span>
              </span>
              <input
                value={draft.model}
                disabled={readOnlyBuiltin}
                onChange={(e) => onChange({ ...draft, model: e.target.value })}
                placeholder="provider:model (optional)"
              />
            </label>
          </div>

          <label className="skill-field">
            <span>
              Message template <span className="skill-field-hint">optional · {'{{input}}'}</span>
            </span>
            <input
              value={draft.userTemplate}
              disabled={readOnlyBuiltin}
              onChange={(e) => onChange({ ...draft, userTemplate: e.target.value })}
              placeholder="Translate this: {{input}}"
            />
          </label>

          {draft.kind === 'tools' && (
            <div className="skill-field">
              <span>
                Allowed tools <span className="skill-field-hint">the agent can only use these</span>
              </span>
              <div className="skill-tool-grid">
                {BROWSER_TOOLS.map((tool) => {
                  const on = draft.allowedTools.includes(tool.name);
                  return (
                    <button
                      key={tool.name}
                      type="button"
                      disabled={readOnlyBuiltin}
                      className={on ? 'tool-toggle on' : 'tool-toggle'}
                      aria-pressed={on}
                      onClick={() =>
                        onChange({
                          ...draft,
                          allowedTools: on
                            ? draft.allowedTools.filter((n) => n !== tool.name)
                            : [...draft.allowedTools, tool.name],
                        })
                      }
                    >
                      {tool.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {draft.kind === 'workflow' && (
            <SkillSteps
              steps={draft.steps}
              disabled={readOnlyBuiltin}
              error={fieldErrors.steps}
              onChange={(steps) => onChange({ ...draft, steps })}
              onRecord={onRecordSteps}
              onTestRun={onTestRunWorkflow}
            />
          )}

          <SkillSites
            matches={draft.matches}
            excludeMatches={draft.excludeMatches}
            siteOnly={draft.siteOnly}
            suggest={draft.suggest}
            disabled={readOnlyBuiltin}
            error={fieldErrors.matches}
            patternInputRef={sitePatternRef}
            onChange={(patch) => onChange({ ...draft, ...patch })}
          />

          <SkillSurfacesEditor
            surfaces={draft.surfaces}
            invocation={draft.invocation}
            disabled={readOnlyBuiltin}
            inlineUsedCount={inlineUsedCount}
            ntpUsedCount={ntpUsedCount}
            error={fieldErrors.surfaces}
            onChange={(next) => onChange({ ...draft, surfaces: next })}
          />

          <SkillConnections
            requirements={draft.requires.mcp}
            disabled={readOnlyBuiltin}
            onChange={(mcp) => onChange({ ...draft, requires: { mcp } })}
          />

          <SkillOutput
            output={draft.output}
            disabled={readOnlyBuiltin}
            error={fieldErrors.output}
            onChange={(output) => onChange({ ...draft, output })}
          />

          <div className="skill-field">
            <span>What the agent sees</span>
            <pre className="skills-preview-code" data-testid="skill-agent-preview">
              {catalogPreview}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
