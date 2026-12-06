import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebSpeechSTT } from '../../src/voice/stt';

describe('16.T3 — File test: WebSpeechSTT (Web Speech API)', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockRecognitionInstance: any;

  beforeEach(() => {
    mockRecognitionInstance = {
      start: vi.fn(),
      stop: vi.fn(),
      abort: vi.fn(),
      lang: 'en-US',
      continuous: true,
      interimResults: true,
      onresult: null,
      onerror: null,
    };

    const MockSpeechRecognition = vi.fn().mockImplementation(() => mockRecognitionInstance);

    // Mock window.SpeechRecognition
    // @ts-expect-error test mock
    window.SpeechRecognition = MockSpeechRecognition;
    // @ts-expect-error test mock
    delete window.webkitSpeechRecognition;
  });

  it('throws error when SpeechRecognition is not supported in the context', () => {
    // @ts-expect-error test cleanup
    delete window.SpeechRecognition;
    // @ts-expect-error test cleanup
    delete window.webkitSpeechRecognition;

    expect(() => new WebSpeechSTT()).toThrow(/SpeechRecognition not supported/i);
  });

  it('triggers onFinal with the finalized text when isFinal is true', () => {
    const stt = new WebSpeechSTT({ language: 'ar-SA' });
    const finalCb = vi.fn();

    stt.onFinal(finalCb);
    stt.start();
    expect(mockRecognitionInstance.start).toHaveBeenCalledTimes(1);
    expect(mockRecognitionInstance.lang).toBe('ar-SA');

    mockRecognitionInstance.onresult({
      resultIndex: 0,
      results: [{ 0: { transcript: 'مرحبا بك في كوميت' }, isFinal: true, length: 1 }],
    });

    expect(finalCb).toHaveBeenCalledWith('مرحبا بك في كوميت');
  });

  it('triggers onPartial with the live text when isFinal is false', () => {
    const stt = new WebSpeechSTT({ language: 'en-US' });
    const finalCb = vi.fn();
    const partialCb = vi.fn();

    stt.onFinal(finalCb);
    stt.onPartial(partialCb);

    mockRecognitionInstance.onresult({
      resultIndex: 0,
      results: [{ 0: { transcript: 'summarize the' }, isFinal: false, length: 1 }],
    });

    expect(partialCb).toHaveBeenCalledWith('summarize the');
    expect(finalCb).not.toHaveBeenCalled();
  });

  it('accumulates every finalized segment across a continuous session', () => {
    const stt = new WebSpeechSTT({ language: 'en-US' });
    const finalCb = vi.fn();
    const partialCb = vi.fn();
    stt.onFinal(finalCb);
    stt.onPartial(partialCb);
    stt.start();

    // First utterance finalized
    mockRecognitionInstance.onresult({
      resultIndex: 0,
      results: [{ 0: { transcript: 'open the settings page' }, isFinal: true, length: 1 }],
    });
    expect(finalCb).toHaveBeenLastCalledWith('open the settings page');

    // Second utterance: interim then final — earlier words must NOT be lost
    mockRecognitionInstance.onresult({
      resultIndex: 1,
      results: [
        { 0: { transcript: 'open the settings page' }, isFinal: true, length: 1 },
        { 0: { transcript: 'and turn on dark mode' }, isFinal: false, length: 1 },
      ],
    });
    expect(partialCb).toHaveBeenLastCalledWith('open the settings page and turn on dark mode');

    mockRecognitionInstance.onresult({
      resultIndex: 1,
      results: [
        { 0: { transcript: 'open the settings page' }, isFinal: true, length: 1 },
        { 0: { transcript: 'and turn on dark mode' }, isFinal: true, length: 1 },
      ],
    });
    expect(finalCb).toHaveBeenLastCalledWith('open the settings page and turn on dark mode');
  });

  it('resets the accumulator on start()', () => {
    const stt = new WebSpeechSTT();
    const finalCb = vi.fn();
    stt.onFinal(finalCb);

    stt.start();
    mockRecognitionInstance.onresult({
      resultIndex: 0,
      results: [{ 0: { transcript: 'first session' }, isFinal: true, length: 1 }],
    });
    stt.start(); // new session
    mockRecognitionInstance.onresult({
      resultIndex: 0,
      results: [{ 0: { transcript: 'second session' }, isFinal: true, length: 1 }],
    });
    expect(finalCb).toHaveBeenLastCalledWith('second session');
  });
});
