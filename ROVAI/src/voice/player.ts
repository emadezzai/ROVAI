interface QueueItem {
  buffer: AudioBuffer;
  resolve: () => void;
}

export class AudioPlayer {
  private context: AudioContext;
  private queue: QueueItem[] = [];
  private playing = false;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentItem: QueueItem | null = null;

  constructor() {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.context = new AudioCtx();
  }

  /** Resolves when the buffer has actually finished playing (or was stopped). */
  async play(audioData: ArrayBuffer): Promise<void> {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    // slice buffer to prevent detach issues in decodeAudioData
    const buffer = await this.context.decodeAudioData(audioData.slice(0));
    return new Promise<void>((resolve) => {
      this.queue.push({ buffer, resolve });
      if (!this.playing) {
        this.playNext();
      }
    });
  }

  private playNext(): void {
    const item = this.queue.shift() ?? null;
    this.currentItem = item;
    if (!item) {
      this.playing = false;
      this.currentSource = null;
      return;
    }
    this.playing = true;
    const source = this.context.createBufferSource();
    this.currentSource = source;
    source.buffer = item.buffer;
    source.connect(this.context.destination);
    source.onended = () => {
      item.resolve();
      this.playNext();
    };
    source.start();
  }

  stop(): void {
    // Resolve every pending and the in-flight promise so `play()` callers
    // waiting on "playback finished" unblock on interruption.
    const pending = [...this.queue, ...(this.currentItem ? [this.currentItem] : [])];
    this.queue = [];
    this.currentItem = null;
    this.playing = false;
    if (this.currentSource) {
      const src = this.currentSource;
      this.currentSource = null;
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Ignore if already stopped
      }
    }
    for (const item of pending) item.resolve();
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getContext(): AudioContext {
    return this.context;
  }
}
