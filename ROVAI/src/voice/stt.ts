export interface STTOptions {
  language?: string; // BCP-47, e.g. 'en-US', 'ar-SA'
  continuous?: boolean;
  interimResults?: boolean;
}

export interface SpeechRecognitionResultLike {
  0: { transcript: string };
  isFinal: boolean;
  length: number;
}

export interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

export class WebSpeechSTT {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private recognition: any;
  private onPartialCb: ((text: string) => void) | null = null;
  private onFinalCb: ((text: string) => void) | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private onErrorCb: ((err: any) => void) | null = null;
  // Accumulated finalized speech for this session. With continuous:true the
  // recognizer emits many final segments; we must keep them all, not just the
  // last one, or dictation loses every word except the newest.
  private finalTranscript = '';

  constructor(options: STTOptions = {}) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      throw new Error('SpeechRecognition not supported in this context');
    }

    this.recognition = new SR();
    this.recognition.lang = options.language ?? 'en-US';
    this.recognition.continuous = options.continuous ?? true;
    this.recognition.interimResults = options.interimResults ?? true;

    this.recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (!event.results || event.results.length === 0) return;
      const start = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
      let interim = '';
      let gotFinal = false;
      for (let i = start; i < event.results.length; i++) {
        const r = event.results[i];
        const t = r?.[0]?.transcript || '';
        if (r?.isFinal) {
          this.finalTranscript += (this.finalTranscript && !/\s$/.test(this.finalTranscript) ? ' ' : '') + t.trim();
          gotFinal = true;
        } else {
          interim += t;
        }
      }
      const combined = (this.finalTranscript + (interim ? ` ${interim.trim()}` : '')).trim();
      // Always emit the FULL text so the composer shows everything spoken so far.
      this.onPartialCb?.(combined);
      if (gotFinal) this.onFinalCb?.(this.finalTranscript.trim());
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.recognition.onerror = (err: any) => {
      this.onErrorCb?.(err);
    };
  }

  onPartial(cb: (text: string) => void): void {
    this.onPartialCb = cb;
  }

  onFinal(cb: (text: string) => void): void {
    this.onFinalCb = cb;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onError(cb: (err: any) => void): void {
    this.onErrorCb = cb;
  }

  start(): void {
    this.finalTranscript = '';
    this.recognition.start();
  }

  stop(): void {
    this.recognition.stop();
  }

  abort(): void {
    this.recognition.abort();
  }
}
