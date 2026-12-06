import React, { useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { Select } from '../components/Select';
import { Slider } from '../components/Slider';
import type { Settings } from '../../shared/storage/schemas';
import { Providers } from './Providers';

export interface ModelProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const Model: React.FC<ModelProps> = ({ settings, update }) => {
  const [maxTokensInput, setMaxTokensInput] = useState(settings.maxTokens.toString());

  const handleMaxTokensBlur = () => {
    const val = parseInt(maxTokensInput, 10);
    if (!isNaN(val) && val >= 1 && val <= 32000) {
      update({ maxTokens: val });
    } else {
      setMaxTokensInput(settings.maxTokens.toString());
    }
  };

  return (
    <div className="options-section" data-testid="section-model">
      <h2 className="section-title">Model & AI Configuration</h2>
      <p className="section-subtitle">Choose providers, pick which model does what, and tune inference settings.</p>

      <Providers />

      <div className="settings-card">
        <SettingRow
          title="Model per turn"
          description="Default uses the Chat model. Auto sends short, simple questions to the Fast model and heavy ones to the Chat model."
        >
          <Select
            id="modelSelect"
            value={settings.model === 'auto' ? 'auto' : 'default'}
            onChange={(val) => update({ model: val })}
            options={[
              { label: 'Default (the Chat model)', value: 'default' },
              { label: 'Auto (Fast for simple, Chat for heavy)', value: 'auto' },
            ]}
            ariaLabel="Model per turn"
          />
        </SettingRow>

        <SettingRow
          title="Temperature"
          description="Higher values make output more random, while lower values make it more focused and deterministic."
        >
          <Slider
            id="temperatureSlider"
            min={0}
            max={1.5}
            step={0.05}
            value={settings.temperature}
            onChange={(val) => update({ temperature: val })}
            ariaLabel="Temperature"
          />
        </SettingRow>

        <SettingRow
          title="Max Completion Tokens"
          description="Maximum number of response tokens generated per request (1 - 32,000)."
        >
          <input
            id="maxTokensInput"
            type="number"
            className="options-input"
            style={{ width: '120px' }}
            min={1}
            max={32000}
            value={maxTokensInput}
            onChange={(e) => setMaxTokensInput(e.target.value)}
            onBlur={handleMaxTokensBlur}
            aria-label="Max Completion Tokens"
          />
        </SettingRow>
      </div>
    </div>
  );
};
