import React, { useEffect, useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import { Toggle } from '../components/Toggle';
import { Select } from '../components/Select';
import { Slider } from '../components/Slider';
import { listMicDevices, type MicDevice } from '../../voice/devices';
import type { Settings } from '../../shared/storage/schemas';

export interface VoiceProps {
  settings: Settings;
  update: (partial: Partial<Settings>) => Promise<void>;
}

export const Voice: React.FC<VoiceProps> = ({ settings, update }) => {
  const [mics, setMics] = useState<MicDevice[]>([]);

  useEffect(() => {
    // Device labels are empty until mic permission is granted — still list what
    // we can; Chrome fills in labels after the first getUserMedia grant.
    void listMicDevices().then(setMics);
  }, []);

  const micOptions = [
    { label: 'System default', value: '' },
    ...mics.map((m) => ({
      label: `${m.label}${m.field !== 'unknown' ? ` (${m.field === 'far' ? 'far-field' : 'near-field'})` : ''}`,
      value: m.deviceId,
    })),
  ];

  return (
    <div className="options-section" data-testid="section-voice">
      <h2 className="section-title">Voice & Audio</h2>
      <p className="section-subtitle">Configure voice input and text-to-speech playback (the speech provider is chosen in Model & AI).</p>

      <div className="settings-card">
        <SettingRow
          title="Voice Assistant"
          description="Enable voice input and spoken answers across Sidecar and Overlay."
        >
          <Toggle
            id="voiceEnabled"
            checked={settings.voiceEnabled}
            onChange={(checked) => update({ voiceEnabled: checked })}
            ariaLabel="Enable voice assistant"
          />
        </SettingRow>

        <SettingRow
          title="Voice browser control"
          description="Let voice commands drive the browser agent (open tabs, click, fill forms)."
        >
          <Toggle
            id="voiceBrowserControl"
            checked={settings.voiceBrowserControl}
            disabled={!settings.voiceEnabled}
            onChange={(checked) => update({ voiceBrowserControl: checked })}
            ariaLabel="Voice browser control"
          />
        </SettingRow>

        <SettingRow
          title="Microphone"
          description="Which input device voice capture uses. Far-field mics get stronger noise suppression."
        >
          <Select
            id="micDeviceId"
            value={settings.micDeviceId}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ micDeviceId: val })}
            options={micOptions}
            ariaLabel="Microphone device"
          />
        </SettingRow>

        <SettingRow
          title="Listening mode"
          description="Continuous listens until you stop it; push-to-talk captures while held."
        >
          <Select
            id="voiceMode"
            value={settings.voiceMode}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voiceMode: val as Settings['voiceMode'] })}
            options={[
              { label: 'Continuous', value: 'continuous' },
              { label: 'Push to talk', value: 'push-to-talk' },
            ]}
            ariaLabel="Listening mode"
          />
        </SettingRow>

        <SettingRow
          title="Speech language"
          description="Language passed to the speech recognizer."
        >
          <Select
            id="voiceLanguage"
            value={settings.voiceLanguage}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voiceLanguage: val })}
            options={[
              { label: 'Arabic (Egypt)', value: 'ar-EG' },
              { label: 'English (US)', value: 'en-US' },
              { label: 'English (UK)', value: 'en-GB' },
              { label: 'French', value: 'fr-FR' },
              { label: 'German', value: 'de-DE' },
            ]}
            ariaLabel="Speech language"
          />
        </SettingRow>
      </div>

      <div className="settings-card">
        <SettingRow
          title="Voice Persona"
          description="Choose the voice identity used for speech synthesis."
        >
          <Select
            id="voiceId"
            value={settings.voiceId}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voiceId: val })}
            options={[
              { label: 'Alex (Male — English / Neutral)', value: 'male-en-1' },
              { label: 'Elena (Female — English / Warm)', value: 'female-en-1' },
              { label: 'Tariq (Male — Arabic / Natural)', value: 'male-ar-1' },
              { label: 'Layla (Female — Arabic / Soft)', value: 'female-ar-1' },
            ]}
            ariaLabel="Voice Persona"
          />
        </SettingRow>

        <SettingRow
          title="Playback Speed"
          description="Adjust audio generation speed (0.5x to 2.0x)."
        >
          <Slider
            id="voiceSpeed"
            min={0.5}
            max={2.0}
            step={0.1}
            value={settings.voiceSpeed}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voiceSpeed: val })}
            ariaLabel="Playback Speed"
            unit="x"
          />
        </SettingRow>

        <SettingRow
          title="Pitch"
          description="Voice pitch for generated speech (0.5x to 2.0x)."
        >
          <Slider
            id="voicePitch"
            min={0.5}
            max={2.0}
            step={0.1}
            value={settings.voicePitch}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voicePitch: val })}
            ariaLabel="Pitch"
            unit="x"
          />
        </SettingRow>

        <SettingRow
          title="Output volume"
          description="Volume of spoken answers."
        >
          <Slider
            id="voiceOutputVolume"
            min={0}
            max={1}
            step={0.05}
            value={settings.voiceOutputVolume}
            disabled={!settings.voiceEnabled}
            onChange={(val) => update({ voiceOutputVolume: val })}
            ariaLabel="Output volume"
          />
        </SettingRow>
      </div>

      <div className="settings-card">
        <h3 className="card-title">Audio processing</h3>

        <SettingRow title="Echo cancellation" description="Remove speaker feedback from mic input.">
          <Toggle
            id="voiceEchoCancellation"
            checked={settings.voiceEchoCancellation}
            disabled={!settings.voiceEnabled}
            onChange={(checked) => update({ voiceEchoCancellation: checked })}
            ariaLabel="Echo cancellation"
          />
        </SettingRow>

        <SettingRow title="Noise suppression" description="Filter background noise. Recommended for far-field (laptop) mics.">
          <Toggle
            id="voiceNoiseSuppression"
            checked={settings.voiceNoiseSuppression}
            disabled={!settings.voiceEnabled}
            onChange={(checked) => update({ voiceNoiseSuppression: checked })}
            ariaLabel="Noise suppression"
          />
        </SettingRow>

        <SettingRow title="Auto gain" description="Normalize mic input level automatically.">
          <Toggle
            id="voiceAutoGainControl"
            checked={settings.voiceAutoGainControl}
            disabled={!settings.voiceEnabled}
            onChange={(checked) => update({ voiceAutoGainControl: checked })}
            ariaLabel="Auto gain control"
          />
        </SettingRow>
      </div>
    </div>
  );
};
