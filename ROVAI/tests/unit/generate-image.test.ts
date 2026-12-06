import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockImageModelV4 } from 'ai/test';

const { resolveSlot } = vi.hoisted(() => ({ resolveSlot: vi.fn() }));
vi.mock('../../src/background/llm/providers/slots', () => ({ resolveSlot }));

import { generateImageHandler } from '../../src/background/tools/generate-image';
import { get as getTool } from '../../src/background/tools/registry';
import '../../src/background/tools/generate-image';

const ctx = { updateStatus: vi.fn(), log: vi.fn() } as any;

function slotWith(model: MockImageModelV4) {
  return { model, modelId: 'image-x', providerId: 'openai', entryId: 'openai', choice: { entryId: 'openai', modelId: 'image-x' } };
}

describe('generate_image tool', () => {
  beforeEach(() => {
    resolveSlot.mockResolvedValue(
      slotWith(
        new MockImageModelV4({
          doGenerate: async () => ({
            images: ['QUJD'],
            warnings: [],
            response: { timestamp: new Date(), modelId: 'image-x', headers: {} },
          }),
        }),
      ),
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('is registered', () => {
    expect(getTool('generate_image')).toBeDefined();
  });

  it('requires a prompt', async () => {
    const res: any = await generateImageHandler({}, ctx);
    expect(res.ok).toBe(false);
  });

  it('returns a data URL and asks the image slot for the right size and prompt', async () => {
    const calls: any[] = [];
    const model = new MockImageModelV4({
      doGenerate: async (opts) => {
        calls.push(opts);
        return {
        images: ['QUJD'],
        warnings: [],
        response: { timestamp: new Date(), modelId: 'image-x', headers: {} },
        };
      },
    });
    resolveSlot.mockResolvedValue(slotWith(model));
    const res: any = await generateImageHandler({ prompt: 'a red cube', aspect_ratio: '16:9' }, ctx);
    expect(res.ok).toBe(true);
    expect(res.dataUrl).toMatch(/^data:image\/[a-z]+;base64,QUJD$/);
    expect(res.aspect_ratio).toBe('16:9');
    expect(res.model).toBe('image-x');
    expect(calls[0]).toMatchObject({ prompt: 'a red cube', aspectRatio: '16:9' });
  });

  it('surfaces a provider error instead of throwing', async () => {
    resolveSlot.mockResolvedValue(
      slotWith(new MockImageModelV4({ doGenerate: async () => { throw new Error('auth failed'); } })),
    );
    const res: any = await generateImageHandler({ prompt: 'x' }, ctx);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/auth failed/);
  });

  it('explains how to fix it when no image provider is configured', async () => {
    resolveSlot.mockResolvedValue(null);
    const res: any = await generateImageHandler({ prompt: 'x' }, ctx);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Settings → Providers/);
  });
});
