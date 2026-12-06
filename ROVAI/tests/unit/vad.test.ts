import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SimpleVAD } from '../../src/voice/vad';

describe('16.T4 — File test: SimpleVAD Voice Activity Detection', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockAnalyser: any;
  let frequencyData: Uint8Array;

  beforeEach(() => {
    frequencyData = new Uint8Array(256);

    mockAnalyser = {
      fftSize: 512,
      frequencyBinCount: 256,
      getByteFrequencyData: vi.fn((arr: Uint8Array) => {
        arr.set(frequencyData);
      }),
      connect: vi.fn(),
    };

    const mockContext = {
      createMediaStreamSource: vi.fn(() => ({
        connect: vi.fn(),
      })),
      createAnalyser: vi.fn(() => mockAnalyser),
      close: vi.fn(async () => {}),
      state: 'running',
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).AudioContext = vi.fn().mockImplementation(() => mockContext);
  });

  it('detects speaking when audio energy exceeds threshold', () => {
    // Fill high amplitude audio (avg = 80 > threshold 30)
    frequencyData.fill(80);

    const stream = {} as MediaStream;
    const vad = new SimpleVAD(stream, 30);

    expect(vad.isSpeaking()).toBe(true);
  });

  it('detects silence when audio energy is below threshold', () => {
    // Low amplitude background noise (avg = 10 < threshold 30)
    frequencyData.fill(10);

    const stream = {} as MediaStream;
    const vad = new SimpleVAD(stream, 30);

    expect(vad.isSpeaking()).toBe(false);
  });
});
