import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VoiceRecorder } from '../../src/voice/recorder';

describe('16.T1 — File test: VoiceRecorder API', () => {
  let recorder: VoiceRecorder;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockStream: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockMediaRecorderInstance: any;

  beforeEach(() => {
    mockStream = {
      getTracks: vi.fn(() => [{ stop: vi.fn() }]),
    };

    mockMediaRecorderInstance = {
      start: vi.fn(),
      stop: vi.fn(function (this: any) {
        this.state = 'inactive';
        if (this.onstop) this.onstop();
      }),
      state: 'recording',
      stream: mockStream,
      ondataavailable: null as ((e: any) => void) | null,
      onstop: null as (() => void) | null,
    };

    // Mock MediaRecorder constructor
    const MockMediaRecorder = vi.fn().mockImplementation(() => mockMediaRecorderInstance);
    // @ts-expect-error test mock
    MockMediaRecorder.isTypeSupported = vi.fn(() => true);

    // Mock navigator.mediaDevices
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).navigator = {
      mediaDevices: {
        getUserMedia: vi.fn(async () => mockStream),
      },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).MediaRecorder = MockMediaRecorder;

    recorder = new VoiceRecorder();
  });

  it('starts media stream and collects audio chunks', async () => {
    await recorder.start();
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(mockMediaRecorderInstance.start).toHaveBeenCalledWith(100);

    // Simulate chunk
    const testBlob = new Blob(['chunk1'], { type: 'audio/webm' });
    mockMediaRecorderInstance.ondataavailable({ data: testBlob });

    const resultBlob = await recorder.stop();
    expect(resultBlob.type).toBe('audio/webm');
    expect(mockMediaRecorderInstance.stop).toHaveBeenCalledTimes(1);
  });

  it('exposes active media stream', async () => {
    await recorder.start();
    expect(recorder.getStream()).toBe(mockStream);
  });
});
