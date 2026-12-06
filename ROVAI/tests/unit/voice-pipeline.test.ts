import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VoicePipeline } from '../../src/voice/pipeline';

describe('16.T7 — Unit test: Full Voice Pipeline Flow', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockSpeechRecognition: any;

  beforeEach(() => {
    mockSpeechRecognition = {
      start: vi.fn(),
      stop: vi.fn(),
      lang: 'en-US',
      continuous: true,
      interimResults: true,
      onresult: null,
      onerror: null,
    };

    // Mock WebSpeech
    // @ts-expect-error test mock
    window.SpeechRecognition = vi.fn().mockImplementation(() => mockSpeechRecognition);

    // Mock Web Audio Context
    const mockAudioContext = {
      createBufferSource: vi.fn(() => ({
        connect: vi.fn(),
        start: vi.fn(),
        buffer: null,
        onended: null,
      })),
      decodeAudioData: vi.fn(async () => ({
        duration: 1.5,
        length: 36000,
        sampleRate: 24000,
      })),
      resume: vi.fn(async () => {}),
      destination: {},
      state: 'running',
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).AudioContext = vi.fn().mockImplementation(() => mockAudioContext);
  });

  it('coordinates STT transcript to LLM request and synthesized voice playback', async () => {
    const pipeline = new VoicePipeline('mock-key');

    // Mock synthesize fetch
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

    const transcriptCalls: string[] = [];
    const responseCalls: string[] = [];

    const callLLM = vi.fn(async (userText: string) => {
      return { text: `Answer to ${userText}` };
    });

    pipeline.startConversation(
      (text) => transcriptCalls.push(text),
      (reply) => responseCalls.push(reply),
      callLLM,
    );

    // Simulate user speech finishing
    mockSpeechRecognition.onresult({
      results: [
        {
          0: { transcript: 'What is ROVAI?' },
          isFinal: true,
          length: 1,
        },
      ],
    });

    // Wait microtasks
    await new Promise((r) => setTimeout(r, 60));

    expect(transcriptCalls).toContain('What is ROVAI?');
    expect(callLLM).toHaveBeenCalledWith('What is ROVAI?');
    expect(responseCalls).toContain('Answer to What is ROVAI?');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    pipeline.stop();
  });
});
