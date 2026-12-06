export interface ExternalSTTOptions {
  provider?: 'deepgram' | 'soniox';
  apiKey: string;
  language?: string;
  sampleRate?: number;
}

export class ExternalSTT {
  private ws: WebSocket | null = null;
  private onPartialCb: ((text: string) => void) | null = null;
  private onFinalCb: ((text: string) => void) | null = null;
  private options: ExternalSTTOptions;

  constructor(options: ExternalSTTOptions) {
    this.options = options;
  }

  onPartial(cb: (text: string) => void): void {
    this.onPartialCb = cb;
  }

  onFinal(cb: (text: string) => void): void {
    this.onFinalCb = cb;
  }

  async start(): Promise<void> {
    const { provider = 'deepgram', apiKey, language = 'en' } = this.options;

    let url = '';
    if (provider === 'deepgram') {
      url = `wss://api.deepgram.com/v1/listen?language=${language}&interim_results=true&encoding=opus`;
    } else {
      url = `wss://api.soniox.com/transcribe-websocket?language=${language}`;
    }

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(url, ['token', apiKey]);

        this.ws.onopen = () => {
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (provider === 'deepgram') {
              const alt = data.channel?.alternatives?.[0];
              if (alt?.transcript) {
                if (data.is_final) {
                  this.onFinalCb?.(alt.transcript);
                } else {
                  this.onPartialCb?.(alt.transcript);
                }
              }
            } else {
              // Soniox format
              const text = data.words?.map((w: { text: string }) => w.text).join(' ') || '';
              if (data.final) {
                this.onFinalCb?.(text);
              } else {
                this.onPartialCb?.(text);
              }
            }
          } catch {
            // Ignore non-json frames
          }
        };

        this.ws.onerror = (err) => {
          reject(err);
        };
      } catch (err) {
        reject(err);
      }
    });
  }

  sendAudioChunk(chunk: ArrayBuffer | Blob): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(chunk);
    }
  }

  stop(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
