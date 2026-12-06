import { describe, it, expect, vi, beforeEach } from 'vitest';
import { synthesize, hexToArrayBuffer, T2A_URL } from '../../src/shared/voice/tts';

describe('16.T2 — File test: MiniMax TTS (T2A)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('converts hex string to ArrayBuffer accurately', () => {
    // Hex 48656c6c6f represents ASCII "Hello"
    const buffer = hexToArrayBuffer('48656c6c6f');
    expect(buffer.byteLength).toBe(5);

    const bytes = new Uint8Array(buffer);
    expect(bytes[0]).toBe(0x48); // 'H'
    expect(bytes[1]).toBe(0x65); // 'e'
    expect(bytes[2]).toBe(0x6c); // 'l'
    expect(bytes[3]).toBe(0x6c); // 'l'
    expect(bytes[4]).toBe(0x6f); // 'o'
  });

  it('sends valid MiniMax T2A request with authorization and payload format', async () => {
    const apiKey = 'test-minimax-key-12345';
    const text = 'Welcome to ROVAI Clone';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          audio: '48656c6c6f', // "Hello" in hex
          status: 2,
        },
      }),
    });
    globalThis.fetch = fetchMock;

    const result = await synthesize(apiKey, text, {
      voiceId: 'male-qn-qingse',
      speed: 1.2,
      format: 'mp3',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];

    // Assert exact confirmed URL
    expect(url).toBe(T2A_URL);
    expect(url).toBe('https://api.minimax.io/v1/t2a_v2');

    // Assert headers
    expect(options.headers['Authorization']).toBe(`Bearer ${apiKey}`);
    expect(options.headers['Content-Type']).toBe('application/json');

    // Assert body
    const body = JSON.parse(options.body);
    expect(body.text).toBe(text);
    expect(body.voice_setting).toBeDefined();
    expect(body.voice_setting.voice_id).toBe('male-qn-qingse');
    expect(body.voice_setting.speed).toBe(1.2);
    expect(body.audio_setting).toBeDefined();
    expect(body.audio_setting.format).toBe('mp3');

    // Assert result
    expect(result.byteLength).toBe(5);
  });
});
