import React, { useState, useEffect } from 'react';
import { SettingRow } from '../components/SettingRow';
import { Toggle } from '../components/Toggle';
import { clearStore } from '../../shared/storage/idb';
import { exportAllData } from '../../shared/storage/backup';
import * as managed from '../../shared/storage/managed';
import { analytics, counters } from '../../shared/analytics';
import type { Settings } from '../../shared/storage/schemas';

export interface PrivacyProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const Privacy: React.FC<PrivacyProps> = ({ settings, update }) => {
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [blockedDomains, setBlockedDomains] = useState<string[]>([]);
  const [runHistoryEnabled, setRunHistoryEnabled] = useState(true);

  useEffect(() => {
    // Load blocked domains from managed storage policy if configured
    managed.get<string[]>('blockedDomains').then((domains) => {
      if (Array.isArray(domains)) {
        setBlockedDomains(domains);
      }
    }).catch(() => {});
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local
        .get('skills.runHistory')
        .then((res) => setRunHistoryEnabled(res?.['skills.runHistory'] !== false))
        .catch(() => {});
    }
  }, []);

  const handleClearConversations = async () => {
    if (!window.confirm('Are you sure you want to delete all chat conversations and messages? This action cannot be undone.')) {
      return;
    }
    try {
      await clearStore('conversations');
      await clearStore('messages');
      setActionStatus('All conversations cleared successfully.');
      setTimeout(() => setActionStatus(null), 3000);
    } catch {
      setActionStatus('Failed to clear conversations.');
    }
  };

  const handleClearMemories = async () => {
    if (!window.confirm('Are you sure you want to delete all stored user memories?')) {
      return;
    }
    try {
      await clearStore('memories');
      setActionStatus('All memories cleared successfully.');
      setTimeout(() => setActionStatus(null), 3000);
    } catch {
      setActionStatus('Failed to clear memories.');
    }
  };

  const handleExportAnalytics = async () => {
    try {
      const events = await analytics.exportData();
      const blob = new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rovai-analytics-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setActionStatus('Analytics events exported successfully.');
      setTimeout(() => setActionStatus(null), 3000);
    } catch {
      setActionStatus('Failed to export analytics.');
    }
  };

  const handleClearAnalytics = async () => {
    if (!window.confirm('Clear all stored local telemetry and counters?')) return;
    try {
      await analytics.clearData();
      await counters.clear();
      setActionStatus('Analytics and counters erased.');
      setTimeout(() => setActionStatus(null), 3000);
    } catch {
      setActionStatus('Failed to clear analytics.');
    }
  };

  const handleExportData = async () => {
    try {
      const dataStr = await exportAllData();
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rovai-data-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setActionStatus('Export downloaded successfully.');
      setTimeout(() => setActionStatus(null), 3000);
    } catch {
      setActionStatus('Failed to export data.');
    }
  };

  return (
    <div className="options-section" data-testid="section-privacy">
      <h2 className="section-title">Privacy & Data Management</h2>
      <p className="section-subtitle">Retain full sovereignty over your local history, cookies, and stored memories.</p>

      {actionStatus && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'var(--accent-glow, rgba(99, 102, 241, 0.15))',
          color: 'var(--accent, #FF4F01)',
          marginBottom: '16px',
          fontSize: '13px',
          fontWeight: 500,
        }}>
          {actionStatus}
        </div>
      )}

      <div className="settings-card">
        <SettingRow
          title="Telemetry & Diagnostics"
          description="Send zero personal browsing or chat data. Only crash traces and error events."
        >
          <Toggle
            id="privacyTelemetry"
            checked={settings.telemetryEnabled}
            onChange={(checked) => update({ telemetryEnabled: checked })}
            ariaLabel="Telemetry & Diagnostics"
          />
        </SettingRow>

        <SettingRow
          title="Skill Run History & Details"
          description="Store skill execution inputs, previews, token usage, and trace links for the Runs inspector."
        >
          <Toggle
            id="skillRunHistory"
            checked={runHistoryEnabled}
            onChange={(checked) => {
              setRunHistoryEnabled(checked);
              if (typeof chrome !== 'undefined' && chrome.storage?.local) {
                void chrome.storage.local.set({ 'skills.runHistory': checked }).catch(() => {});
              }
            }}
            ariaLabel="Skill Run History"
            data-testid="toggle-skill-run-history"
          />
        </SettingRow>

        <SettingRow
          title="Clear Conversations"
          description="Permanently erase all chat transcripts, tool histories, and message logs."
        >
          <button
            type="button"
            className="danger-btn"
            onClick={handleClearConversations}
          >
            Clear Chats
          </button>
        </SettingRow>

        <SettingRow
          title="Clear Personal Memories"
          description="Erase long-term learned preferences, context pins, and fact memories."
        >
          <button
            type="button"
            className="danger-btn"
            onClick={handleClearMemories}
          >
            Clear Memories
          </button>
        </SettingRow>

        <SettingRow
          title="Export Stored Data"
          description="Download a local JSON backup of all conversations, memories, and settings."
        >
          <button
            type="button"
            className="secondary-btn"
            onClick={handleExportData}
          >
            Export Backup
          </button>
        </SettingRow>

        <SettingRow
          title="Local Analytics & Telemetry"
          description="View or purge buffered crash reports, anonymous event logs, and usage counters."
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={handleExportAnalytics}
              data-testid="btn-export-analytics"
            >
              Export Analytics
            </button>
            <button
              type="button"
              className="danger-btn"
              onClick={handleClearAnalytics}
              data-testid="btn-clear-analytics"
            >
              Clear Analytics
            </button>
          </div>
        </SettingRow>

        <SettingRow
          title="Organization Blocked Domains"
          description="Domains where ROVAI agent and CDP capture are restricted by enterprise policy."
        >
          {blockedDomains.length > 0 ? (
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: 'var(--fg-secondary)' }}>
              {blockedDomains.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : (
            <span style={{ fontSize: '13px', color: 'var(--fg-secondary)' }}>
              No enterprise domain restrictions applied.
            </span>
          )}
        </SettingRow>
      </div>
    </div>
  );
};
