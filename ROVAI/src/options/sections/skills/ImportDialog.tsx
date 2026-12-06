import React, { useEffect, useRef, useState } from 'react';
import { fetchPackage } from '../../../shared/skills/fetch-package';
import { parsePackage, type SkillPackage } from '../../../shared/skills/package';

export interface ImportDialogProps {
  open: boolean;
  importDisabled: boolean;
  onParsed: (packages: SkillPackage[]) => void;
  onClose: () => void;
}

export const ImportDialog: React.FC<ImportDialogProps> = ({
  open,
  importDisabled,
  onParsed,
  onClose,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'url' | 'file' | 'paste'>('url');
  const [url, setUrl] = useState('');
  const [pasted, setPasted] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', 'true');
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open]);

  if (!open) return null;

  const handleImportUrl = async () => {
    if (!url.trim() || importDisabled) return;
    setParsing(true);
    setError(null);
    try {
      const pkgs = await fetchPackage(url.trim());
      onParsed(pkgs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch skill URL.');
    } finally {
      setParsing(false);
    }
  };

  const handleImportPaste = async () => {
    if (!pasted.trim() || importDisabled) return;
    setParsing(true);
    setError(null);
    try {
      const pkgs = await parsePackage(pasted.trim());
      onParsed(pkgs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid SKILL.md or JSON content.');
    } finally {
      setParsing(false);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || importDisabled) return;
    setParsing(true);
    setError(null);
    try {
      const pkgs = await parsePackage(Array.from(files));
      onParsed(pkgs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid package file(s).');
    } finally {
      setParsing(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="skills-dialog"
      data-testid="skill-import-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="skills-dialog-head">
        <h3>Import skill</h3>
        <button type="button" className="skill-site-del" aria-label="Close import" onClick={onClose}>
          ×
        </button>
      </div>

      {importDisabled ? (
        <div className="skills-banner skills-banner--warn" data-testid="skill-import-locked">
          Managed by your organization: external skill importing is disabled.
        </div>
      ) : (
        <div className="skills-dialog-body">
          <div className="skills-seg" role="tablist">
            {(['url', 'file', 'paste'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                data-testid={`skill-import-tab-${m}`}
                className={`skills-seg-btn${mode === m ? ' on' : ''}`}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
              >
                {m === 'url' ? 'From URL' : m === 'file' ? 'File / Zip' : 'Paste SKILL.md'}
              </button>
            ))}
          </div>

          {mode === 'url' && (
            <div className="skill-field">
              <label htmlFor="skill-import-url">GitHub folder URL, raw SKILL.md, or .zip URL</label>
              <input
                id="skill-import-url"
                data-testid="skill-import-url-input"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/org/repo/tree/main/skills/my-skill"
              />
              <button
                type="button"
                className="primary-btn"
                disabled={parsing || !url.trim()}
                data-testid="skill-import-url-submit"
                onClick={handleImportUrl}
              >
                {parsing ? 'Fetching…' : 'Review & import'}
              </button>
            </div>
          )}

          {mode === 'file' && (
            <div className="skill-field">
              <label htmlFor="skill-import-files">Choose `.zip`, `SKILL.md`, `.json`, or bundle files</label>
              <input
                ref={fileRef}
                id="skill-import-files"
                data-testid="skill-import-file-input"
                type="file"
                multiple
                accept=".zip,.md,.json,application/zip,text/markdown,application/json"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
          )}

          {mode === 'paste' && (
            <div className="skill-field">
              <label htmlFor="skill-import-paste">Paste SKILL.md frontmatter or skill JSON</label>
              <textarea
                id="skill-import-paste"
                data-testid="skill-import-paste-input"
                rows={8}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="---&#10;name: My Skill&#10;slug: my-skill&#10;---&#10;Instructions…"
              />
              <button
                type="button"
                className="primary-btn"
                disabled={parsing || !pasted.trim()}
                data-testid="skill-import-paste-submit"
                onClick={handleImportPaste}
              >
                {parsing ? 'Parsing…' : 'Review & import'}
              </button>
            </div>
          )}

          {error && (
            <div className="skills-banner skills-banner--error" role="alert" data-testid="skill-import-error">
              {error}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};
