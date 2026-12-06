import React, { useMemo, useState } from 'react';
import type { OutputColumn } from '../../shared/skills/output';
import { chainTargets, serializeChainRows, toCsv } from '../../shared/skills/output';
import type { Skill } from '../../shared/skills/schema';
import type { SkillOutputPart } from '../state/types';

export interface SkillTableProps {
  output: SkillOutputPart;
  skills?: Skill[];
  onChainSkill?: (skillId: string, rowsJson: string, truncatedCount: number) => void;
  onRetry?: () => void;
  onEditOutputDef?: () => void;
}

const INITIAL_WINDOW = 50;

export const SkillTable: React.FC<SkillTableProps> = ({
  output,
  skills = [],
  onChainSkill,
  onRetry,
  onEditOutputDef,
}) => {
  const [showAll, setShowAll] = useState(false);
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [chainOpen, setChainOpen] = useState(false);

  const missingSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of output.missing ?? []) {
      s.add(`${m.row}:${m.col}`);
    }
    return s;
  }, [output.missing]);

  const matchingTargets = useMemo(
    () => new Set(chainTargets(skills, output.columns as OutputColumn[]).map((t) => t.id)),
    [skills, output.columns],
  );

  if (output.mismatch) {
    return (
      <div className="skill-table-mismatch" data-testid="skill-table-mismatch" role="alert">
        <div className="skill-table-mismatch-title">
          Structured output validation failed twice
        </div>
        {output.errors && output.errors.length > 0 && (
          <ul className="skill-table-mismatch-errors">
            {output.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
        <div className="skill-table-toolbar">
          {onRetry && (
            <button type="button" className="secondary-btn" data-testid="skill-table-retry" onClick={onRetry}>
              Try again
            </button>
          )}
          {onEditOutputDef && (
            <button type="button" className="secondary-btn" onClick={onEditOutputDef}>
              Edit output definition
            </button>
          )}
        </div>
      </div>
    );
  }

  const visibleRows = showAll ? output.rows : output.rows.slice(0, INITIAL_WINDOW);

  const handleCopyCsv = async () => {
    const csv = toCsv(output.columns as OutputColumn[], output.rows);
    try {
      await navigator.clipboard?.writeText?.(csv);
      setCopiedCsv(true);
      setTimeout(() => setCopiedCsv(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const handleDownloadCsv = () => {
    const csv = toCsv(output.columns as OutputColumn[], output.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skill-output.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
      const sel = window.getSelection()?.toString() || '';
      if (!sel.trim()) {
        e.preventDefault();
        const tsv = [
          output.columns.map((c) => c.name).join('\t'),
          ...output.rows.map((r) => output.columns.map((c) => String(r[c.name] ?? '')).join('\t')),
        ].join('\n');
        void navigator.clipboard?.writeText?.(tsv).catch(() => {});
      }
    }
  };

  return (
    <div className="skill-table-wrap" data-testid="skill-table" onKeyDown={handleKeyDown} tabIndex={0}>
      <div className="skill-table-toolbar">
        <div className="skill-table-meta">
          <span>{output.rows.length} rows</span>
          {(output.missingCount ?? 0) > 0 && (
            <span className="skill-table-missing-badge" data-testid="skill-table-missing-count">
              {output.missingCount} missing
            </span>
          )}
        </div>
        <div className="skill-table-actions">
          <button
            type="button"
            className="secondary-btn"
            data-testid="skill-table-copy-csv"
            onClick={handleCopyCsv}
          >
            {copiedCsv ? 'Copied CSV' : 'Copy CSV'}
          </button>
          <button
            type="button"
            className="secondary-btn"
            data-testid="skill-table-download-csv"
            onClick={handleDownloadCsv}
          >
            Download
          </button>
          {skills.length > 0 && onChainSkill && (
            <div className="skill-table-chain-wrap">
              <button
                type="button"
                className="secondary-btn"
                data-testid="skill-table-chain-btn"
                onClick={() => setChainOpen((v) => !v)}
              >
                Send to skill…
              </button>
              {chainOpen && (
                <div className="skill-table-chain-menu" data-testid="skill-table-chain-menu" role="menu">
                  {skills.map((sk) => {
                    const eligible = matchingTargets.has(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        role="menuitem"
                        disabled={!eligible}
                        data-testid={`skill-chain-target-${sk.slug}`}
                        className="skill-table-chain-item"
                        onClick={() => {
                          setChainOpen(false);
                          const serialized = serializeChainRows(output.rows);
                          onChainSkill(sk.id, serialized.json, serialized.truncatedCount);
                        }}
                      >
                        /{sk.slug} · {sk.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="skill-table-scroll">
        <table className="skill-output-table">
          <thead>
            <tr>
              {output.columns.map((col) => (
                <th key={col.name} className={col.type === 'number' ? 'is-num' : ''}>
                  {col.name}
                  {col.required && <span aria-label="required">*</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rIdx) => (
              <tr key={rIdx}>
                {output.columns.map((col) => {
                  const isMissing = missingSet.has(`${rIdx}:${col.name}`);
                  const val = row[col.name];
                  return (
                    <td
                      key={col.name}
                      className={`${col.type === 'number' ? 'is-num' : ''}${isMissing ? ' skill-table-cell--missing' : ''}`}
                      data-testid={isMissing ? `skill-cell-missing-${rIdx}-${col.name}` : undefined}
                    >
                      {isMissing ? (
                        <span className="skill-cell-missing-label">missing</span>
                      ) : val === undefined || val === null ? (
                        ''
                      ) : typeof val === 'boolean' ? (
                        val ? 'true' : 'false'
                      ) : (
                        String(val)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!showAll && output.rows.length > INITIAL_WINDOW && (
        <button
          type="button"
          className="secondary-btn"
          data-testid="skill-table-show-all"
          onClick={() => setShowAll(true)}
        >
          Show all ({output.rows.length} rows)
        </button>
      )}
    </div>
  );
};
