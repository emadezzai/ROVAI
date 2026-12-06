import { useCallback, useEffect, useRef, useState } from 'react';
import { VOICE_MSG, type VoiceState } from '../../voice/ipc';

export type VoiceMode = 'dictation' | 'converse';

export interface UseVoiceOptions {
  locale?: string;
  mode?: VoiceMode;
  /** Called with the live transcript (interim + final) — used to fill the composer. */
  onTranscript?: (text: string, isFinal: boolean) => void;
}

export interface UseVoiceReturn {
  state: VoiceState;
  transcript: string;
  responseText: string;
  error: string | null;
  active: boolean;
  toggle: () => void;
  start: () => void;
  stop: () => void;
}

/**
 * Drives voice input. START/STOP go to the service worker (handlers/voice.ts),
 * which runs speech-to-text in an offscreen document and relays transcripts.
 *
 * mode 'dictation' (default): transcript is streamed back via `onTranscript` and
 * nothing else happens — the caller writes it into the message box.
 * mode 'converse': the SW also sends each final transcript to the LLM and plays
 * back MiniMax TTS.
 */
export function useVoice(options: UseVoiceOptions | string = {}): UseVoiceReturn {
  const opts: UseVoiceOptions = typeof options === 'string' ? { locale: options } : options;
  const { locale = 'en', mode = 'dictation', onTranscript } = opts;

  const [state, setState] = useState<VoiceState>('idle');
  const [transcript, setTranscript] = useState('');
  const [responseText, setResponseText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    const om = typeof chrome !== 'undefined' ? chrome.runtime?.onMessage : undefined;
    if (!om || typeof om.addListener !== 'function') return;
    const listener = (msg: { type?: string; payload?: Record<string, unknown> }) => {
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === VOICE_MSG.STATE_CHANGE) {
        const next = msg.payload?.state as VoiceState | undefined;
        if (next) setState(next);
        if (next === 'error') setError(String(msg.payload?.error || 'Voice error'));
        else if (next && next !== 'idle') setError(null);
        if (next === 'idle') activeRef.current = false;
        if (typeof msg.payload?.responseText === 'string') setResponseText(msg.payload.responseText);
      } else if (msg.type === VOICE_MSG.TRANSCRIPT) {
        const text = msg.payload?.text;
        if (typeof text === 'string') {
          setTranscript(text);
          if (text.trim()) onTranscriptRef.current?.(text, Boolean(msg.payload?.isFinal));
        }
      }
    };
    try {
      om.addListener(listener);
    } catch {
      return;
    }
    return () => {
      try {
        om.removeListener(listener);
      } catch {
        /* ignore */
      }
    };
  }, []);

  const sendVoice = useCallback((message: Record<string, unknown>): boolean => {
    const rt = typeof chrome !== 'undefined' ? chrome.runtime : undefined;
    if (!rt || typeof rt.sendMessage !== 'function') return false;
    try {
      const p = rt.sendMessage(message);
      if (p && typeof (p as Promise<unknown>).catch === 'function') {
        (p as Promise<unknown>).catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const start = useCallback(() => {
    activeRef.current = true;
    setTranscript('');
    setResponseText('');
    setError(null);
    setState('listening');
    const ok = sendVoice({
      type: VOICE_MSG.START,
      payload: { language: locale === 'ar' ? 'ar-SA' : 'en-US', mode },
    });
    if (!ok) {
      setState('idle');
      activeRef.current = false;
    }
  }, [locale, mode, sendVoice]);

  const stop = useCallback(() => {
    activeRef.current = false;
    setState('idle');
    sendVoice({ type: VOICE_MSG.STOP });
  }, [sendVoice]);

  const toggle = useCallback(() => {
    if (activeRef.current || state !== 'idle') stop();
    else start();
  }, [state, start, stop]);

  useEffect(
    () => () => {
      if (activeRef.current) sendVoice({ type: VOICE_MSG.STOP });
    },
    [sendVoice],
  );

  return {
    state,
    transcript,
    responseText,
    error,
    active: state !== 'idle',
    toggle,
    start,
    stop,
  };
}
