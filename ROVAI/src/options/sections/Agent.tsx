import React from 'react';
import { SettingRow } from '../components/SettingRow';
import { Toggle } from '../components/Toggle';
import { Slider } from '../components/Slider';
import type { Settings } from '../../shared/storage/schemas';

export interface AgentProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const Agent: React.FC<AgentProps> = ({ settings, update }) => {
  return (
    <div className="options-section" data-testid="section-agent">
      <h2 className="section-title">Agent</h2>
      <p className="section-subtitle">
        How the browser agent behaves — step limits, confirmations, and what it's allowed to touch.
      </p>

      <div className="settings-card">
        <SettingRow
          title="Max steps per task"
          description="Hard cap on agent iterations before it stops (5–200)."
        >
          <Slider
            id="agentMaxSteps"
            min={5}
            max={200}
            step={5}
            value={settings.agentMaxSteps}
            onChange={(val) => update({ agentMaxSteps: val })}
            ariaLabel="Max agent steps"
          />
        </SettingRow>

        <SettingRow
          title="Task timeout"
          description="Seconds before a running task is stopped (30–3600)."
        >
          <Slider
            id="agentTaskTimeoutSec"
            min={30}
            max={3600}
            step={30}
            value={settings.agentTaskTimeoutSec}
            onChange={(val) => update({ agentTaskTimeoutSec: val })}
            ariaLabel="Task timeout"
            unit="s"
          />
        </SettingRow>

        <SettingRow
          title="Confirm destructive actions"
          description="Ask before closing tabs, clearing data, or submitting forms."
        >
          <Toggle
            id="agentConfirmDestructive"
            checked={settings.agentConfirmDestructive}
            onChange={(c) => update({ agentConfirmDestructive: c })}
            ariaLabel="Confirm destructive actions"
          />
        </SettingRow>

        <SettingRow
          title="Pause when you take over"
          description="Auto-pause the agent when your input is detected on the page."
        >
          <Toggle
            id="agentAutoPauseOnInput"
            checked={settings.agentAutoPauseOnInput}
            onChange={(c) => update({ agentAutoPauseOnInput: c })}
            ariaLabel="Auto pause on user input"
          />
        </SettingRow>
      </div>

      <div className="settings-card">
        <h3 className="card-title">Capabilities</h3>

        <SettingRow title="Local file access" description="Allow the agent to read file:// pages you open.">
          <Toggle
            id="agentLocalFileAccess"
            checked={settings.agentLocalFileAccess}
            onChange={(c) => update({ agentLocalFileAccess: c })}
            ariaLabel="Local file access"
          />
        </SettingRow>

        <SettingRow title="Downloads" description="Allow the agent to download files.">
          <Toggle
            id="agentAllowDownloads"
            checked={settings.agentAllowDownloads}
            onChange={(c) => update({ agentAllowDownloads: c })}
            ariaLabel="Allow downloads"
          />
        </SettingRow>

        <SettingRow title="Tab creation" description="Allow the agent to open new tabs.">
          <Toggle
            id="agentAllowTabCreation"
            checked={settings.agentAllowTabCreation}
            onChange={(c) => update({ agentAllowTabCreation: c })}
            ariaLabel="Allow tab creation"
          />
        </SettingRow>

        <SettingRow title="Tab grouping" description="Allow the agent to group/ungroup tabs.">
          <Toggle
            id="agentAllowTabGrouping"
            checked={settings.agentAllowTabGrouping}
            onChange={(c) => update({ agentAllowTabGrouping: c })}
            ariaLabel="Allow tab grouping"
          />
        </SettingRow>
      </div>

      <div className="settings-card">
        <h3 className="card-title">Progress</h3>

        <SettingRow title="Progress descriptions" description="Stream the agent's step-by-step status to the overlay.">
          <Toggle
            id="agentProgressDescriptions"
            checked={settings.agentProgressDescriptions}
            onChange={(c) => update({ agentProgressDescriptions: c })}
            ariaLabel="Progress descriptions"
          />
        </SettingRow>

        <SettingRow title="Progress screenshots" description="Show live page screenshots while the agent works.">
          <Toggle
            id="agentProgressScreenshots"
            checked={settings.agentProgressScreenshots}
            onChange={(c) => update({ agentProgressScreenshots: c })}
            ariaLabel="Progress screenshots"
          />
        </SettingRow>
      </div>
    </div>
  );
};
