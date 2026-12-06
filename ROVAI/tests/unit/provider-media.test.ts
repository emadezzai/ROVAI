import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockSpeechModelV4, MockTranscriptionModelV4 } from 'ai/test';

const { resolveSlot } = vi.hoisted(() => ({ resolveSlot: vi.fn() }));
vi.mock('../../src/background/llm/providers/slots', () => ({ resolveSlot, hasSlot: vi.fn() }));

import { speakText, transcribeAudio, speechProviderId } from '../../src/background/llm/providers/media';
import { offerableTools } from '../../src/background/llm/providers/capabilities';
import * as slots from '../../src/background/llm/providers/slots';

const slot = (model: unknown, providerId = 'openai') => ({ model, modelId: 'm', providerId, entryId: providerId, choice: { entryId: providerId, modelId: 'm' } });

describe('speech and transcription slots (AC-03)', () => {
  beforeEach(() => resolveSlot.mockReset());

  it('speakText sends text, voice and speed to the speech slot model', async () => {
    const calls: any[] = [];
    const model = new MockSpeechModelV4({
      doGenerate: async (opts) => {
        calls.push(opts);
        return { audio: new Uint8Array([1, 2, 3]), warnings: [], response: { timestamp: new Date(), modelId: 'm', headers: {} } };
      },
    });
    resolveSlot.mockResolvedValue(slot(model));
    const audio = await speakText('hello', { voice: 'alloy', speed: 1.2 });
    expect([...audio]).toEqual([1, 2, 3]);
    expect(calls[0]).toMatchObject({ text: 'hello', voice: 'alloy', speed: 1.2 });
  });

  it('transcribeAudio returns the text from the transcription slot model', async () => {
    const model = new MockTranscriptionModelV4({
      doGenerate: async () => ({ text: 'hi there', segments: [], language: 'en', durationInSeconds: 1, warnings: [], response: { timestamp: new Date(), modelId: 'm', headers: {} } }),
    });
    resolveSlot.mockResolvedValue(slot(model));
    expect(await transcribeAudio(new Uint8Array([9]))).toBe('hi there');
  });

  it('say what to do when the slot has no provider', async () => {
    resolveSlot.mockResolvedValue(null);
    await expect(speakText('x')).rejects.toThrow(/Settings → Providers/);
    await expect(transcribeAudio('AAAA')).rejects.toThrow(/Settings → Providers/);
    expect(await speechProviderId()).toBeNull();
  });
});

describe('offerableTools', () => {
  it('hides generate_image unless an image provider exists, and keeps everything else', async () => {
    const tools = [{ name: 'browser_read' }, { name: 'generate_image' }];
    vi.spyOn(slots, 'hasSlot').mockResolvedValue(false);
    expect((await offerableTools(tools)).map((t) => t.name)).toEqual(['browser_read']);
    vi.spyOn(slots, 'hasSlot').mockResolvedValue(true);
    expect((await offerableTools(tools)).map((t) => t.name)).toEqual(['browser_read', 'generate_image']);
  });
});
