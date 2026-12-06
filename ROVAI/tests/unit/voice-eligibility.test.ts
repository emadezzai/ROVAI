import { describe, it, expect, vi, afterEach } from 'vitest';

const { getSettings } = vi.hoisted(() => ({ getSettings: vi.fn() }));
vi.mock('../../src/shared/storage/settings', () => ({ getSettings }));

import { checkControlBrowserEligibility } from '../../src/background/voice/eligibility';

describe('checkControlBrowserEligibility', () => {
  afterEach(() => vi.clearAllMocks());

  it('is eligible by default', async () => {
    getSettings.mockResolvedValue({ voiceEnabled: true, voiceBrowserControl: true });
    expect(await checkControlBrowserEligibility()).toEqual({ eligible: true });
  });

  it('is not eligible when voice is disabled', async () => {
    getSettings.mockResolvedValue({ voiceEnabled: false, voiceBrowserControl: true });
    const r = await checkControlBrowserEligibility();
    expect(r.eligible).toBe(false);
    expect(r.reason).toMatch(/disabled/i);
  });

  it('is not eligible when voice browser control is disabled', async () => {
    getSettings.mockResolvedValue({ voiceEnabled: true, voiceBrowserControl: false });
    expect((await checkControlBrowserEligibility()).eligible).toBe(false);
  });

  it('defaults to eligible if settings throw', async () => {
    getSettings.mockRejectedValue(new Error('no storage'));
    expect((await checkControlBrowserEligibility()).eligible).toBe(true);
  });
});
