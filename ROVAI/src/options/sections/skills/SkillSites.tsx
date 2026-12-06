import React, { useEffect, useMemo, useRef, useState } from 'react';
import { compilePattern, matchesUrl } from '../../../shared/skills/match';

export interface SkillSitesProps {
  matches: string[];
  excludeMatches: string[];
  siteOnly: boolean;
  suggest: boolean;
  disabled?: boolean;
  error?: string;
  patternInputRef?: React.RefObject<HTMLInputElement>;
  onChange: (patch: {
    matches?: string[];
    excludeMatches?: string[];
    siteOnly?: boolean;
    suggest?: boolean;
  }) => void;
}

export const SkillSites: React.FC<SkillSitesProps> = ({
  matches,
  excludeMatches,
  siteOnly,
  suggest,
  disabled = false,
  error,
  patternInputRef,
  onChange,
}) => {
  const [scopedMode, setScopedMode] = useState<'all' | 'sites'>(
    matches.length > 0 || excludeMatches.length > 0 ? 'sites' : 'all',
  );
  const [newPattern, setNewPattern] = useState('');
  const [newKind, setNewKind] = useState<'include' | 'exclude'>('include');
  const [localError, setLocalError] = useState<string | null>(null);
  const [testUrl, setTestUrl] = useState('');
  const [debouncedUrl, setDebouncedUrl] = useState('');
  const fallbackRef = useRef<HTMLInputElement>(null);
  const inputRef = patternInputRef ?? fallbackRef;

  useEffect(() => {
    if (matches.length > 0 || excludeMatches.length > 0) {
      setScopedMode('sites');
    } else {
      setScopedMode('all');
    }
  }, [matches.length, excludeMatches.length]);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedUrl(testUrl.trim()), 150);
    return () => clearTimeout(id);
  }, [testUrl]);

  const testResult = useMemo(() => {
    if (!debouncedUrl) return null;
    try {
      new URL(debouncedUrl);
    } catch {
      return { valid: false as const, matched: false };
    }
    return {
      valid: true as const,
      matched: matchesUrl({ matches, excludeMatches }, debouncedUrl).match,
    };
  }, [debouncedUrl, matches, excludeMatches]);

  const rows = useMemo(
    () => [
      ...matches.map((p, i) => ({ kind: 'include' as const, pattern: p, index: i })),
      ...excludeMatches.map((p, i) => ({ kind: 'exclude' as const, pattern: p, index: i })),
    ],
    [matches, excludeMatches],
  );

  const commitPattern = (rawPattern: string, kind: 'include' | 'exclude' = newKind) => {
    const cleaned = rawPattern.trim();
    if (!cleaned) return;
    const check = compilePattern(cleaned);
    if (!check.ok) {
      setLocalError(check.error);
      inputRef.current?.focus();
      return;
    }
    setLocalError(null);
    if (kind === 'include') {
      if (!matches.includes(cleaned)) {
        onChange({ matches: [...matches, cleaned] });
      }
    } else if (!excludeMatches.includes(cleaned)) {
      onChange({ excludeMatches: [...excludeMatches, cleaned] });
    }
    setNewPattern('');
    setScopedMode('sites');
  };

  const removeRow = (kind: 'include' | 'exclude', index: number) => {
    if (kind === 'include') {
      const next = matches.filter((_, i) => i !== index);
      onChange({
        matches: next,
        ...(next.length === 0 ? { siteOnly: false } : {}),
      });
    } else {
      onChange({ excludeMatches: excludeMatches.filter((_, i) => i !== index) });
    }
  };

  const useCurrentSite = async () => {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.url) return;
      const u = new URL(tab.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        commitPattern(`${u.origin}/*`, 'include');
      }
    } catch {
      /* ignore non-http active tabs */
    }
  };

  const effectiveError = error || localError;

  return (
    <div className="skill-field skill-sites" data-testid="skill-sites-section">
      <span>Where it applies</span>
      <div className="skills-seg" role="radiogroup" aria-label="Where it applies">
        <button
          type="button"
          role="radio"
          aria-checked={scopedMode === 'all'}
          disabled={disabled}
          data-testid="skill-scope-all"
          className={`skills-seg-btn${scopedMode === 'all' ? ' on' : ''}`}
          onClick={() => {
            setScopedMode('all');
            setLocalError(null);
            onChange({ matches: [], excludeMatches: [], siteOnly: false });
          }}
        >
          Everywhere
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={scopedMode === 'sites'}
          disabled={disabled}
          data-testid="skill-scope-sites"
          className={`skills-seg-btn${scopedMode === 'sites' ? ' on' : ''}`}
          onClick={() => {
            setScopedMode('sites');
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
        >
          Only these sites
        </button>
      </div>

      {scopedMode === 'sites' && (
        <div className="skill-sites-box">
          {rows.length > 0 && (
            <ul className="skill-site-list" data-testid="skill-site-list">
              {rows.map((r) => (
                <li
                  key={`${r.kind}-${r.pattern}-${r.index}`}
                  className="skill-site-row"
                  tabIndex={disabled ? -1 : 0}
                  onKeyDown={(e) => {
                    if (!disabled && (e.key === 'Delete' || e.key === 'Backspace')) {
                      e.preventDefault();
                      removeRow(r.kind, r.index);
                    }
                  }}
                >
                  <span className={`skill-site-kind ${r.kind}`}>
                    {r.kind === 'include' ? 'Include' : 'Exclude'}
                  </span>
                  <code className="skill-site-pattern">{r.pattern}</code>
                  {!disabled && (
                    <button
                      type="button"
                      className="skill-site-del"
                      aria-label={`Remove pattern ${r.pattern}`}
                      onClick={() => removeRow(r.kind, r.index)}
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!disabled && (
            <div className="skill-site-add">
              <select
                aria-label="Pattern rule type"
                data-testid="skill-site-pattern-kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as 'include' | 'exclude')}
              >
                <option value="include">Include</option>
                <option value="exclude">Exclude</option>
              </select>
              <input
                ref={inputRef}
                data-testid="skill-site-pattern-input"
                className={effectiveError ? 'invalid' : ''}
                value={newPattern}
                onChange={(e) => {
                  setNewPattern(e.target.value);
                  if (localError) setLocalError(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    commitPattern(newPattern, newKind);
                  }
                }}
                placeholder="https://*.atlassian.net/browse/*"
              />
              <button
                type="button"
                className="secondary-btn"
                data-testid="skill-site-add-btn"
                onClick={() => commitPattern(newPattern, newKind)}
              >
                Add
              </button>
              <button
                type="button"
                className="secondary-btn"
                data-testid="skill-use-current-site"
                onClick={() => void useCurrentSite()}
              >
                Use current site
              </button>
            </div>
          )}

          {effectiveError && (
            <span className="skill-field-error" data-testid="skill-site-error" role="alert">
              {effectiveError}
            </span>
          )}

          <div className="skill-site-test">
            <input
              data-testid="skill-site-test-input"
              value={testUrl}
              onChange={(e) => setTestUrl(e.target.value)}
              placeholder="Test a URL (e.g. https://acme.atlassian.net/browse/PLAT-1)"
            />
            {testResult && (
              <span
                className={`skill-site-test-badge ${testResult.matched ? 'ok' : 'no'}`}
                data-testid="skill-site-test-result"
              >
                {!testResult.valid
                  ? 'Enter full URL'
                  : testResult.matched
                    ? 'Matches'
                    : 'Does not match'}
              </span>
            )}
          </div>

          <div className="skill-site-checks">
            <label className="skill-check">
              <input
                type="checkbox"
                data-testid="skill-site-suggest"
                checked={suggest}
                disabled={disabled}
                onChange={(e) => onChange({ suggest: e.target.checked })}
              />
              <span>Suggest when opening this site</span>
            </label>
            <label className="skill-check">
              <input
                type="checkbox"
                data-testid="skill-site-only"
                checked={siteOnly}
                disabled={disabled || matches.length === 0}
                onChange={(e) => onChange({ siteOnly: e.target.checked })}
              />
              <span>Hide on other sites</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
