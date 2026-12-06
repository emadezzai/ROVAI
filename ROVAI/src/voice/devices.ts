// Microphone enumeration + near/far-field classification.
// Classifies the input device to pick audio constraints:
// far-field (laptop arrays, webcam mics) gets stronger processing than
// near-field (headsets, buds, dedicated mics right at the mouth).

export type MicField = 'near' | 'far' | 'unknown';

const FAR_FIELD_HINTS = [
  'built-in', 'internal', 'array', 'webcam', 'facetime', 'monitor',
  'display', 'speaker', 'laptop', 'macbook', 'default',
];
const NEAR_FIELD_HINTS = [
  'headset', 'headphone', 'airpods', 'buds', 'earphone', 'earbuds',
  'usb', 'external', 'wireless', 'bluetooth', 'yeti', 'blue', 'rode',
  'shure', 'logitech', 'hyperx',
];

export function classifyMicDevice(label: string | undefined | null): MicField {
  const l = (label ?? '').toLowerCase();
  if (!l) return 'unknown';
  // Explicit near-field wins — a "headset mic array" is still at the mouth.
  if (NEAR_FIELD_HINTS.some((h) => l.includes(h))) return 'near';
  if (FAR_FIELD_HINTS.some((h) => l.includes(h))) return 'far';
  return 'far'; // unlabeled built-ins are almost always far-field arrays
}

export interface MicDevice {
  deviceId: string;
  label: string;
  field: MicField;
}

export async function listMicDevices(): Promise<MicDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${d.deviceId.slice(0, 8)}`,
        field: classifyMicDevice(d.label),
      }));
  } catch {
    return [];
  }
}

export interface MicConstraints {
  deviceId?: string;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

// Far-field mics get all processing; near-field can relax echo cancellation.
export function constraintsFor(field: MicField, prefs?: Partial<MicConstraints>): MicConstraints {
  const base: MicConstraints = {
    echoCancellation: true,
    noiseSuppression: field === 'far',
    autoGainControl: field === 'far',
    ...prefs,
  };
  return base;
}
