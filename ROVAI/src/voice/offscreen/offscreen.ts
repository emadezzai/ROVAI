import { WebSpeechSTT } from '../stt';
import { AudioPlayer } from '../player';
import { SimpleVAD } from '../vad';
import { VOICE_MSG, VOICE_OFFSCREEN_TAG } from '../ipc';

let stt: WebSpeechSTT | null = null;
const player = new AudioPlayer();

// Barge-in monitor state — while TTS plays we watch the mic; sustained speech
// means the user is interrupting, so we stop playback.
let bargeStream: MediaStream | null = null;
let bargeVad: SimpleVAD | null = null;
let bargeActive = false;

function stopBargeMonitor(): void {
  bargeActive = false;
  bargeStream?.getTracks().forEach((t) => t.stop());
  bargeStream = null;
  void bargeVad?.close();
  bargeVad = null;
}

async function startBargeMonitor(): Promise<void> {
  if (bargeActive) return;
  try {
    // echoCancellation keeps our own TTS output out of the mic signal.
    bargeStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    bargeVad = new SimpleVAD(bargeStream, 28);
    bargeActive = true;
    let hits = 0;
    const loop = () => {
      if (!bargeActive || !bargeVad) return;
      if (bargeVad.isSpeaking()) {
        hits += 1;
        // ~4 consecutive loud frames ≈ real speech, not a click/pop.
        if (hits >= 4) {
          stopBargeMonitor();
          player.stop();
          toSw(VOICE_MSG.STATE_CHANGE, { state: 'idle' });
          return;
        }
      } else {
        hits = 0;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } catch {
    // Mic unavailable — playback continues without barge-in.
  }
}

function toSw(type: string, payload?: unknown): void {
  chrome.runtime.sendMessage({ type, payload, [VOICE_OFFSCREEN_TAG]: 'reply' }).catch(() => {});
}

function hexToBuffer(hex: string): ArrayBuffer {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.substring(i, i + 2), 16);
  }
  return bytes.buffer;
}

function startStt(language: string): void {
  if (stt) stt.stop();
  stt = new WebSpeechSTT({ language, continuous: true, interimResults: true });
  stt.onPartial((text) => toSw(VOICE_MSG.TRANSCRIPT, { text, isFinal: false }));
  stt.onFinal((text) => toSw(VOICE_MSG.TRANSCRIPT, { text, isFinal: true }));
  stt.onError((err) =>
    toSw(VOICE_MSG.STATE_CHANGE, { state: 'error', error: err?.error || String(err) }),
  );
  stt.start();
  toSw(VOICE_MSG.STATE_CHANGE, { state: 'listening' });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    // Only act on messages the service worker relayed to us.
    if (!message || typeof message !== 'object' || message[VOICE_OFFSCREEN_TAG] !== 'to') {
      return;
    }

    if (message.type === VOICE_MSG.START) {
      try {
        // Warm up mic permission so SpeechRecognition can attach.
        navigator.mediaDevices
          ?.getUserMedia({ audio: true })
          .then((s) => s.getTracks().forEach((t) => t.stop()))
          .catch(() => {})
          .finally(() => startStt(message.payload?.language || 'en-US'));
        sendResponse({ success: true });
      } catch (err) {
        toSw(VOICE_MSG.STATE_CHANGE, { state: 'error', error: String(err) });
        sendResponse({ success: false, error: String(err) });
      }
      return true;
    }

    if (message.type === VOICE_MSG.STOP) {
      stopBargeMonitor();
      stt?.stop();
      stt = null;
      player.stop();
      toSw(VOICE_MSG.STATE_CHANGE, { state: 'idle' });
      sendResponse({ success: true });
      return true;
    }

    if (message.type === VOICE_MSG.SYNTHESIZE_REQUEST) {
      const audioHex = message.payload?.audioHex as string | undefined;
      if (!audioHex) {
        sendResponse({ success: false, error: 'no audioHex' });
        return true;
      }
      // Start the barge-in mic monitor alongside playback — the user can cut
      // the reply short by just talking.
      void startBargeMonitor();
      player
        .play(hexToBuffer(audioHex))
        .then(() => {
          stopBargeMonitor();
          toSw(VOICE_MSG.STATE_CHANGE, { state: 'idle' });
          sendResponse({ success: true });
        })
        .catch((err) => {
          stopBargeMonitor();
          toSw(VOICE_MSG.STATE_CHANGE, { state: 'error', error: err?.message || String(err) });
          sendResponse({ success: false, error: String(err) });
        });
      return true;
    }

    return undefined;
  });
}
