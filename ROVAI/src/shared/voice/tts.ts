export const T2A_URL = 'https://api.minimax.io/v1/t2a_v2';

export interface TTSOptions {
  voiceId?: string;
  speed?: number;
  pitch?: number;
  volume?: number;
  format?: 'mp3' | 'pcm' | 'flac' | 'wav' | 'opus';
  sampleRate?: 8000 | 16000 | 22050 | 24000 | 32000 | 44100;
  model?: string;
}

export function hexToArrayBuffer(hex: string): ArrayBuffer {
  const cleanHex = hex.replace(/[^0-9a-fA-F]/g, '');
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
  }
  return bytes.buffer;
}

export async function synthesize(
  apiKey: string,
  text: string,
  opts: TTSOptions = {},
): Promise<ArrayBuffer> {
  const response = await fetch(T2A_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model ?? 'speech-2.8-hd',
      text,
      stream: false,
      voice_setting: {
        voice_id: opts.voiceId ?? 'male-qn-qingse',
        speed: opts.speed ?? 1.0,
        pitch: opts.pitch ?? 0,
        vol: opts.volume ?? 1.0,
      },
      audio_setting: {
        format: opts.format ?? 'mp3',
        sample_rate: opts.sampleRate ?? 24000,
        channel: 1,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`TTS HTTP error: ${response.status} ${response.statusText}`);
  }

  const json = await response.json();
  const hex = json.data?.audio as string | undefined;
  if (!hex) {
    throw new Error(`TTS failed: ${JSON.stringify(json.base_resp ?? json)}`);
  }
  return hexToArrayBuffer(hex);
}

export async function synthesizeStream(
  apiKey: string,
  text: string,
  onChunk: (chunk: ArrayBuffer) => void,
  opts: TTSOptions = {},
): Promise<void> {
  const response = await fetch(T2A_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model ?? 'speech-2.8-hd',
      text,
      stream: true,
      voice_setting: {
        voice_id: opts.voiceId ?? 'male-qn-qingse',
        speed: opts.speed ?? 1.0,
        pitch: opts.pitch ?? 0,
        vol: opts.volume ?? 1.0,
      },
      audio_setting: {
        format: opts.format ?? 'pcm',
        sample_rate: opts.sampleRate ?? 24000,
        channel: 1,
      },
    }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`TTS Stream HTTP error: ${response.status} ${response.statusText}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  let reading = true;
  while (reading) {
    const { done, value } = await reader.read();
    if (done) {
      reading = false;
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      try {
        const event = JSON.parse(line.slice(5).trim());
        const hex = event.data?.audio;
        if (hex) {
          onChunk(hexToArrayBuffer(hex));
        }
        if (event.data?.status === 2) {
          return;
        }
      } catch {
        // Skip malformed chunk
      }
    }
  }
}
