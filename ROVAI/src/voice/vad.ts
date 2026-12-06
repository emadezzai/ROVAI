export class SimpleVAD {
  private context: AudioContext;
  private analyser: AnalyserNode;
  private threshold = 30;

  constructor(stream: MediaStream, customThreshold = 30) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.context = new AudioCtx();
    const source = this.context.createMediaStreamSource(stream);
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 512;
    source.connect(this.analyser);
    this.threshold = customThreshold;
  }

  isSpeaking(): boolean {
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    if (data.length === 0) return false;
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    return avg > this.threshold;
  }

  async close(): Promise<void> {
    if (this.context.state !== 'closed') {
      await this.context.close();
    }
  }
}
