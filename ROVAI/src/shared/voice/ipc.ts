export const VOICE_MSG = {
  START: 'VOICE_START',
  STOP: 'VOICE_STOP',
  TRANSCRIPT: 'VOICE_TRANSCRIPT',
  AUDIO_CHUNK: 'VOICE_AUDIO_CHUNK',
  STATE_CHANGE: 'VOICE_STATE_CHANGE',
  SYNTHESIZE_REQUEST: 'VOICE_SYNTHESIZE_REQUEST',
  SPEAK_TEXT: 'VOICE_SPEAK_TEXT',
} as const;

export const VOICE_OFFSCREEN_TAG = '__voiceOffscreen';

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export function arrayBufferToHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export interface VoiceTranscriptPayload {
  text: string;
  isFinal: boolean;
}

export interface VoiceStateChangePayload {
  state: VoiceState;
  error?: string;
}
