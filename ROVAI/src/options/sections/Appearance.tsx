import React from 'react';
import { SettingRow } from '../components/SettingRow';
import { Select } from '../components/Select';
import type { Settings } from '../../shared/storage/schemas';

export interface AppearanceProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const Appearance: React.FC<AppearanceProps> = ({ settings, update }) => {
  const accentColors = [
    { label: 'Axolotl Flame (Default)', value: '#FF4F01' },
    { label: 'Coral Peach', value: '#FF8A66' },
    { label: 'Amber', value: '#f59e0b' },
    { label: 'Rose', value: '#f43f5e' },
    { label: 'Emerald', value: '#10b981' },
    { label: 'Indigo', value: '#6366f1' },
  ];

  return (
    <div className="options-section" data-testid="section-appearance">
      <h2 className="section-title">Appearance & Theming</h2>
      <p className="section-subtitle">Customize the visual theme, layout position, and accent colors.</p>

      <div className="settings-card">
        <SettingRow
          title="Theme Mode"
          description="Switch between system auto-detection, dark mode, or light mode."
        >
          <Select
            id="themeMode"
            value={settings.theme}
            onChange={(val) => update({ theme: val as 'system' | 'light' | 'dark' })}
            options={[
              { label: 'Auto (Follow System)', value: 'system' },
              { label: 'Dark Mode', value: 'dark' },
              { label: 'Light Mode', value: 'light' },
            ]}
            ariaLabel="Theme Mode"
          />
        </SettingRow>

        <SettingRow
          title="Sidecar Dock Position"
          description="Choose which side of the browser window the side panel docks into."
        >
          <Select
            id="sidecarPosition"
            value={settings.sidecarPosition}
            onChange={(val) => update({ sidecarPosition: val as 'left' | 'right' })}
            options={[
              { label: 'Right Side (Recommended)', value: 'right' },
              { label: 'Left Side', value: 'left' },
            ]}
            ariaLabel="Sidecar Dock Position"
          />
        </SettingRow>

        <SettingRow
          title="Accent Color"
          description="Select a signature tint for buttons, highlights, and active tabs."
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="color"
              id="accentColorPicker"
              value={settings.accentColor}
              onChange={(e) => update({ accentColor: e.target.value })}
              style={{
                width: '36px',
                height: '36px',
                padding: '2px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'transparent',
                cursor: 'pointer',
              }}
              aria-label="Custom Accent Color"
            />
            <div style={{ display: 'flex', gap: '6px' }}>
              {accentColors.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  title={color.label}
                  onClick={() => update({ accentColor: color.value })}
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    backgroundColor: color.value,
                    border: settings.accentColor === color.value ? '2px solid #ffffff' : 'none',
                    outline: settings.accentColor === color.value ? '2px solid var(--accent)' : 'none',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>
        </SettingRow>
      </div>
    </div>
  );
};
