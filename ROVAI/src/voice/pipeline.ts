import { WebSpeechSTT, STTOptions } from './stt';
import { AudioPlayer } from './player';
import { synthesize, TTSOptions } from '../shared/voice/tts';

export class VoicePipeline {
  private stt: WebSpeechSTT;
  private player: AudioPlayer;
  private apiKey: string;
  private ttsOptions: TTSOptions;
  private isRunning = false;

  constructor(apiKey: string, options: STTOptions = {}, ttsOptions: TTSOptions = {}) {
    this.apiKey = apiKey;
    this.stt = new WebSpeechSTT(options);
    this.player = new AudioPlayer();
    this.ttsOptions = ttsOptions;
  }

  startConversation(
    onTranscript: (text: string) => void,
    onResponseText: (text: string) => void,
    callLLM: (userText: string) => Promise<{ text: string }>,
  ): void {
    this.isRunning = true;
    this.stt.onFinal(async (text) => {
      if (!this.isRunning || !text.trim()) return;
      onTranscript(text);

      try {
        // 1. Send to LLM
        const response = await callLLM(text);
        if (!this.isRunning) return;
        onResponseText(response.text);

        // 2. Synthesize speech via MiniMax T2A
        if (this.apiKey && response.text.trim()) {
          const audio = await synthesize(this.apiKey, response.text, this.ttsOptions);
          if (!this.isRunning) return;

          // 3. Play generated speech
          await this.player.play(audio);
        }
      } catch (err) {
        console.error('[VoicePipeline] Error in voice interaction flow:', err);
      }
    });

    this.stt.start();
  }

  stop(): void {
    this.isRunning = false;
    this.stt.stop();
    this.player.stop();
  }

  getSTT(): WebSpeechSTT {
    return this.stt;
  }

  getPlayer(): AudioPlayer {
    return this.player;
  }
}
