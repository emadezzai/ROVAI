import React from 'react';
import { SettingRow } from '../components/SettingRow';
import { Toggle } from '../components/Toggle';
import { Select } from '../components/Select';
import type { Settings } from '../../shared/storage/schemas';

export interface GeneralProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const General: React.FC<GeneralProps> = ({ settings, update }) => {
  return (
    <div className="options-section" data-testid="section-general">
      <h2 className="section-title">General Settings</h2>
      <p className="section-subtitle">Configure core browser integration and behaviors.</p>

      <div className="settings-card">
        <SettingRow
          title="Auto-open on selection"
          description="Automatically open the ROVAI sidecar whenever text is highlighted on a webpage."
        >
          <Toggle
            id="autoOpenOnSelection"
            checked={settings.autoOpenOnSelection}
            onChange={(checked) => update({ autoOpenOnSelection: checked })}
            ariaLabel="Auto-open on selection"
          />
        </SettingRow>

        <SettingRow
          title="Interface Language"
          description="Select your preferred language for the extension interface."
        >
          <Select
            id="language"
            value={settings.language}
            onChange={(val) => update({ language: val })}
            options={[
              { label: 'English (US)', value: 'en' },
              { label: 'Arabic (العربية)', value: 'ar' },
              { label: 'Spanish (Español)', value: 'es' },
              { label: 'French (Français)', value: 'fr' },
              { label: 'German (Deutsch)', value: 'de' },
              { label: 'Chinese (中文)', value: 'zh' },
              { label: 'Japanese (日本語)', value: 'ja' },
              { label: 'Portuguese (Português)', value: 'pt' },
            ]}
            ariaLabel="Interface Language"
          />
        </SettingRow>

        <SettingRow
          title="Anonymous Telemetry"
          description="Help improve ROVAI by sending anonymous usage statistics and error logs."
        >
          <Toggle
            id="telemetryEnabled"
            checked={settings.telemetryEnabled}
            onChange={(checked) => update({ telemetryEnabled: checked })}
            ariaLabel="Anonymous Telemetry"
          />
        </SettingRow>

        <SettingRow
          title="Setup Guide"
          description="Re-open the first-run onboarding tour to reconfigure permissions and shortcuts."
        >
          <button
            type="button"
            className="nav-btn-next"
            style={{ fontSize: '12px', padding: '6px 14px' }}
            onClick={async () => {
              const { resetOnboarding } = await import('../../shared/onboarding/state');
              await resetOnboarding();
              if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                await chrome.tabs.create({ url: chrome.runtime.getURL('src/onboarding/index.html') });
              }
            }}
            data-testid="btn-rerun-onboarding"
          >
            Show Onboarding Again
          </button>
        </SettingRow>
      </div>
    </div>
  );
};
