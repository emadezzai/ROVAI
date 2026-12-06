import React, { useEffect, useRef, useState } from 'react';
import { capabilities } from '../../../shared/skills/capabilities';
import type { DiffLine } from '../../../shared/skills/diff';
import type { SkillPackage } from '../../../shared/skills/package';
import type { Skill } from '../../../shared/skills/schema';

export interface ReviewDialogProps {
  open: boolean;
  pkg: SkillPackage | null;
  clash?: Skill | null;
  diff?: DiffLine[];
  isUpdate?: boolean;
  installing?: boolean;
  error?: string | null;
  onInstall: (opts: { as: 'new' | 'copy' | 'replace'; reviewed: string[] }) => void;
  onClose: () => void;
}

export const ReviewDialog: React.FC<ReviewDialogProps> = ({
  open,
  pkg,
  clash,
  diff,
  isUpdate = false,
  installing = false,
  error,
  onInstall,
  onClose,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [resolution, setResolution] = useState<'copy' | 'replace'>('copy');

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

  if (!open || !pkg) return null;

  const caps = capabilities(pkg);

  return (
    <dialog
      ref={ref}
      className="skills-dialog"
      data-testid="skill-review-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="skills-dialog-head">
        <h3>
          {isUpdate ? 'Review skill update' : 'Review before installing'}: {pkg.skill.name}
        </h3>
        <button type="button" className="skill-site-del" aria-label="Close review" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="skills-dialog-body">
        <div className="skill-review-meta">
          <span>/{pkg.skill.slug}</span> · <span>{pkg.files.length} attached files</span>
          {pkg.source.url && (
            <>
              {' '}
              · <code>{pkg.source.url}</code>
            </>
          )}
          {pkg.source.commit && <span> · commit {pkg.source.commit.slice(0, 7)}</span>}
        </div>

        <p className="skill-review-notice">
          Starts as <strong>Only you (/slug)</strong> until you run it once manually.
        </p>

        <div className="skill-review-caps" data-testid="skill-review-caps">
          <strong>Capabilities</strong>
          {caps.length === 0 ? (
            <p className="skill-field-hint">Prompt-only instructions (no browser actions or external servers).</p>
          ) : (
            <ul>
              {caps.map((c) => (
                <li key={c.id} className={c.risky ? 'is-risky' : ''}>
                  <span>{c.sentence}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {diff && diff.length > 0 && (
          <pre className="skill-diff-box" data-testid="skill-review-diff">
            {diff.map((d, i) => (
              <div key={i} className={`diff-line diff-line--${d.kind}`}>
                {d.kind === 'add' ? '+ ' : d.kind === 'del' ? '- ' : '  '}
                {d.text}
              </div>
            ))}
          </pre>
        )}

        {clash && !isUpdate && (
          <div className="skills-banner skills-banner--warn" data-testid="skill-review-clash">
            <strong>Slug conflict:</strong> &ldquo;/{clash.slug}&rdquo; already exists ({clash.name}).
            <div className="skill-review-clash-opts">
              <label className="skill-check">
                <input
                  type="radio"
                  name="clash-res"
                  checked={resolution === 'copy'}
                  data-testid="skill-clash-copy"
                  onChange={() => setResolution('copy')}
                />
                <span>Save as a copy ({clash.slug}-2)</span>
              </label>
              <label className="skill-check">
                <input
                  type="radio"
                  name="clash-res"
                  checked={resolution === 'replace'}
                  data-testid="skill-clash-replace"
                  onChange={() => setResolution('replace')}
                />
                <span>Replace existing skill</span>
              </label>
            </div>
          </div>
        )}

        {error && (
          <div className="skills-banner skills-banner--error" role="alert">
            {error}
          </div>
        )}
      </div>

      <div className="skills-dialog-foot">
        <button type="button" className="secondary-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary-btn"
          disabled={installing}
          data-testid="skill-review-install-btn"
          onClick={() =>
            onInstall({
              as: isUpdate ? 'replace' : clash ? resolution : 'new',
              reviewed: caps.map((c) => c.id),
            })
          }
        >
          {installing ? 'Installing…' : isUpdate ? 'Apply update' : 'Install skill'}
        </button>
      </div>
    </dialog>
  );
};
