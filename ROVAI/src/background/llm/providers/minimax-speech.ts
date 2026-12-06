import type { SpeechModelV4 } from '@ai-sdk/provider';
import { hexToArrayBuffer } from '../../../shared/voice/tts';

interface MiniMaxSpeechConfig {
  apiKey?: string;
  /** Host root for the T2A endpoint; defaults to MiniMax's documented API host. */
  baseURL?: string;
}

/**
 * MiniMax text-to-speech as an AI SDK speech model. `@ai-sdk/minimax` ships language, image and
 * video models only, so this fills the gap using the documented `POST /v1/t2a_v2` endpoint.
 * MiniMax-specific knobs (pitch, volume, sample rate) go in `providerOptions.minimax`.
 */
export function createMiniMaxSpeechModel(cfg: MiniMaxSpeechConfig, modelId: string): SpeechModelV4 {
  const host = (cfg.baseURL ?? 'https://api.minimax.io').replace(/\/+$/, '').replace(/\/anthropic(\/v1)?$/, '');
  return {
    specificationVersion: 'v4',
    provider: 'minimax.speech',
    modelId,
    async doGenerate(options) {
      const mm = (options.providerOptions?.minimax ?? {}) as Record<string, unknown>;
      const format = options.outputFormat ?? 'mp3';
      const response = await fetch(`${host}/v1/t2a_v2`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfg.apiKey ?? ''}`, 'Content-Type': 'application/json', ...options.headers } as Record<string, string>,
        body: JSON.stringify({
          model: modelId,
          text: options.text,
          stream: false,
          voice_setting: {
            voice_id: options.voice ?? 'male-qn-qingse',
            speed: options.speed ?? 1.0,
            pitch: typeof mm.pitch === 'number' ? mm.pitch : 0,
            vol: typeof mm.volume === 'number' ? mm.volume : 1.0,
          },
          audio_setting: {
            format,
            sample_rate: typeof mm.sampleRate === 'number' ? mm.sampleRate : 24000,
            channel: 1,
          },
        }),
        signal: options.abortSignal,
      });
      if (!response.ok) throw new Error(`MiniMax speech HTTP ${response.status} ${response.statusText}`);
      const json = (await response.json()) as { data?: { audio?: string }; base_resp?: unknown };
      const hex = json.data?.audio;
      if (!hex) throw new Error(`MiniMax speech failed: ${JSON.stringify(json.base_resp ?? json)}`);
      return {
        audio: new Uint8Array(hexToArrayBuffer(hex)),
        warnings: [],
        response: { timestamp: new Date(), modelId, headers: Object.fromEntries(response.headers.entries()) },
      };
    },
  };
}
