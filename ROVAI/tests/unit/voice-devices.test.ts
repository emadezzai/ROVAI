import { describe, it, expect } from 'vitest';
import { classifyMicDevice, constraintsFor } from '../../src/voice/devices';
import { SettingsSchema } from '../../src/shared/storage/schemas';

describe('classifyMicDevice', () => {
  it('classifies built-in / array mics as far-field', () => {
    expect(classifyMicDevice('Built-in Microphone')).toBe('far');
    expect(classifyMicDevice('MacBook Pro Microphone')).toBe('far');
    expect(classifyMicDevice('FaceTime HD Camera (Built-in)')).toBe('far');
  });

  it('classifies headsets / earbuds as near-field', () => {
    expect(classifyMicDevice('AirPods Pro')).toBe('near');
    expect(classifyMicDevice('Logitech USB Headset')).toBe('near');
    expect(classifyMicDevice('Blue Yeti Stereo Microphone')).toBe('near');
  });

  it('handles unknown / empty labels', () => {
    expect(classifyMicDevice('')).toBe('unknown');
    expect(classifyMicDevice(undefined)).toBe('unknown');
    expect(classifyMicDevice('Something Entirely Different')).toBe('far');
  });
});

describe('constraintsFor', () => {
  it('gives far-field mics full processing', () => {
    const c = constraintsFor('far');
    expect(c).toMatchObject({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
  });

  it('relaxes suppression for near-field', () => {
    const c = constraintsFor('near');
    expect(c.noiseSuppression).toBe(false);
  });

  it('honors user overrides', () => {
    const c = constraintsFor('near', { noiseSuppression: true });
    expect(c.noiseSuppression).toBe(true);
  });
});

describe('voice settings schema', () => {
  it('defaults are sane', () => {
    const s = SettingsSchema.parse({});
    expect(s.voiceMode).toBe('continuous');
    expect(s.voiceLanguage).toBe('ar-EG');
    expect(s.voicePitch).toBe(1.0);
    expect(s.voiceOutputVolume).toBe(1);
    expect(s.voiceNoiseSuppression).toBe(true);
    expect(s.micDeviceId).toBe('');
  });
});
