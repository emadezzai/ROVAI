import React, { useState, useEffect } from 'react';
import { SettingRow } from '../components/SettingRow';
import {
  Shortcut,
  formatShortcutForPlatform,
} from '../../shared/shortcuts/registry';
import {
  getCustomShortcuts,
  setCustomShortcut,
  resetShortcut,
} from '../../shared/shortcuts/customizer';
import { detectConflict } from '../../shared/shortcuts/conflicts';

export const Shortcuts: React.FC = () => {
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform);

  useEffect(() => {
    getCustomShortcuts().then((list) => {
      setShortcuts(list);
    });
  }, []);

  const handleStartCapture = (id: string) => {
    setCapturingId(id);
    setConflictWarning(null);
    setStatusMessage('Press the desired key combination...');
  };

  const handleKeyDown = async (e: React.KeyboardEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();

    // Ignore pure modifier presses
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
      return;
    }

    const parts: string[] = [];
    if (e.metaKey) parts.push('Cmd');
    if (e.ctrlKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    // Format single key nicely (uppercase for letters/digits)
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    parts.push(key);

    const combo = parts.join('+');

    // Check conflicts
    const hasConflict = await detectConflict(combo, 'global', id);
    if (hasConflict) {
      setConflictWarning(`Warning: "${combo}" is already assigned to another command.`);
    } else {
      setConflictWarning(null);
    }

    await setCustomShortcut(id, combo);
    const updated = await getCustomShortcuts();
    setShortcuts(updated);
    setCapturingId(null);
    setStatusMessage(`Saved shortcut for ${id}: ${combo}`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleReset = async (id: string) => {
    await resetShortcut(id);
    const updated = await getCustomShortcuts();
    setShortcuts(updated);
    setStatusMessage('Restored default shortcut.');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const openChromeShortcuts = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    }
  };

  return (
    <div className="options-section" data-testid="section-shortcuts">
      <h2 className="section-title">Keyboard Shortcuts</h2>
      <p className="section-subtitle">
        Click on any shortcut badge to record a new key combination or resolve conflicts.
      </p>

      {statusMessage && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'var(--accent-glow, rgba(99, 102, 241, 0.15))',
            color: 'var(--accent, #FF4F01)',
            marginBottom: '16px',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          {statusMessage}
        </div>
      )}

      {conflictWarning && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.15)',
            color: '#ef4444',
            marginBottom: '16px',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          ⚠️ {conflictWarning}
        </div>
      )}

      <div className="settings-card">
        {shortcuts.map((s) => {
          const currentKey = formatShortcutForPlatform(s, isMac);
          const isCapturing = capturingId === s.id;

          return (
            <SettingRow
              key={s.id}
              title={s.name}
              description={`${s.description} (${s.scope} scope)`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className={`shortcut-badge-btn ${isCapturing ? 'capturing' : ''}`}
                  onClick={() => handleStartCapture(s.id)}
                  onKeyDown={(e) => (isCapturing ? handleKeyDown(e, s.id) : undefined)}
                  tabIndex={0}
                  style={{
                    display: 'inline-block',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: isCapturing
                      ? '2px solid var(--accent, #FF4F01)'
                      : '1px solid var(--border)',
                    background: isCapturing
                      ? 'var(--accent-glow, rgba(99, 102, 241, 0.2))'
                      : 'var(--bg-tertiary, rgba(255, 255, 255, 0.08))',
                    fontFamily: 'monospace',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: isCapturing ? 'var(--accent)' : 'var(--fg-primary)',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                  title="Click to change shortcut"
                  aria-label={`Change shortcut for ${s.name}`}
                  id={`btn-shortcut-${s.id}`}
                >
                  {isCapturing ? 'Press keys...' : currentKey}
                </button>

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => handleReset(s.id)}
                  title="Reset to default"
                  style={{ padding: '4px 8px', fontSize: '11px' }}
                >
                  Reset
                </button>
              </div>
            </SettingRow>
          );
        })}

        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
          <p style={{ fontSize: '13px', color: 'var(--fg-secondary)', marginBottom: '12px' }}>
            To configure browser-level shortcuts globally across all tabs:
          </p>
          <button
            type="button"
            className="secondary-btn"
            onClick={openChromeShortcuts}
          >
            Configure Shortcuts in Chrome ↗
          </button>
        </div>
      </div>
    </div>
  );
};
