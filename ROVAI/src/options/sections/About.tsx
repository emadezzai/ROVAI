import React, { useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { checkForUpdate, type UpdateStatus } from '../../shared/update-check';

export const About: React.FC = () => {
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);

  const runCheck = async () => {
    setChecking(true);
    try {
      setUpdate(await checkForUpdate());
    } finally {
      setChecking(false);
    }
  };

  const updateLabel = !update
    ? 'Not checked'
    : update.status === 'update_available'
      ? `Update available${update.version ? ` — v${update.version}` : ''}`
      : update.status === 'no_update'
        ? 'Up to date'
        : update.status === 'throttled'
          ? 'Check throttled — try later'
          : `Unavailable${update.detail ? ` (${update.detail})` : ''}`;

  return (
    <div className="options-section" data-testid="section-about">
      <h2 className="section-title">About ROVAI</h2>
      <p className="section-subtitle">ROVAI, an AI-powered browsing assistant built on Chrome MV3 and MiniMax-M3.</p>

      <div className="settings-card">
        <SettingRow
          title="Extension Version"
          description="Chrome Manifest Version 3 production build"
        >
          <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>v0.0.1</span>
        </SettingRow>

        <SettingRow
          title="AI Core Engine"
          description="MiniMax-M3 (Anthropic-compatible endpoint) with 1,000,000 context window"
        >
          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>MiniMax-M3</span>
        </SettingRow>

        <SettingRow
          title="Architecture"
          description="Multi-agent orchestration, Chrome DevTools Protocol (CDP), local IndexedDB encryption"
        >
          <span style={{ fontSize: '13px', color: 'var(--fg-secondary)' }}>MV3 Service Worker + Side Panel</span>
        </SettingRow>

        <SettingRow
          title="Updates"
          description={updateLabel}
        >
          <button
            type="button"
            className="options-link"
            style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', background: 'transparent', color: 'var(--fg-primary)' }}
            onClick={() => void runCheck()}
            disabled={checking}
          >
            {checking ? 'Checking…' : 'Check for updates'}
          </button>
        </SettingRow>

        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', gap: '16px' }}>
            <a
              href="https://ai-sdk.dev/providers"
              target="_blank"
              rel="noopener noreferrer"
              className="options-link"
            >
              Supported AI providers ↗
            </a>
            <a
              href="https://developer.chrome.com/docs/extensions/mv3/"
              target="_blank"
              rel="noopener noreferrer"
              className="options-link"
            >
              Chrome MV3 Guides ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
