import { getSettings } from '../../shared/storage/settings';

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

/**
 * Checks whether voice is allowed to drive the browser
 * (unless the user has turned it off in settings).
 */
export async function checkControlBrowserEligibility(): Promise<EligibilityResult> {
  try {
    const settings = await getSettings();
    if (settings.voiceEnabled === false) {
      return { eligible: false, reason: 'Voice is disabled in settings.' };
    }
    if (settings.voiceBrowserControl === false) {
      return { eligible: false, reason: 'Voice browser control is disabled in settings.' };
    }
    return { eligible: true };
  } catch {
    return { eligible: true };
  }
}
