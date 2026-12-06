import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handle } from '../../src/background/handlers/page-action';

const sentToTabs: unknown[] = [];
let broadcasts: unknown[] = [];

vi.mock('../../src/background/capture/screenshot', () => ({
  captureRegion: vi.fn(async () => 'data:image/jpeg;base64,XYZ'),
}));
vi.mock('../../src/background/state', () => ({
  broadcast: (_target: string, m: unknown) => { broadcasts.push(m); },
}));

describe('region capture → composer attachment', () => {
  beforeEach(() => {
    sentToTabs.length = 0;
    broadcasts = [];
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [{ id: 7 }]),
        sendMessage: vi.fn(async (tabId: number, m: unknown) => { sentToTabs.push({ tabId, m }); }),
      },
    });
  });

  it('CAPTURE_PARTIAL_SCREENSHOT arms the picker in the active tab', async () => {
    const res = await handle({ type: 'CAPTURE_PARTIAL_SCREENSHOT', payload: {} }, {} as chrome.runtime.MessageSender);
    expect(res).toMatchObject({ ok: true, armed: true, tabId: 7 });
    expect(sentToTabs[0]).toMatchObject({ tabId: 7 });
  });

  it('SCREENSHOT_REGION captures, crops and broadcasts to the sidecar', async () => {
    const rect = { x: 10, y: 10, width: 100, height: 50 };
    const res = await handle(
      { type: 'SCREENSHOT_REGION', payload: { rect } },
      { tab: { id: 7 } } as chrome.runtime.MessageSender,
    );
    expect(res).toMatchObject({ ok: true, dataUrl: 'data:image/jpeg;base64,XYZ' });
    expect(broadcasts[0]).toMatchObject({
      type: 'SCREENSHOT_ATTACHED',
      payload: { dataUrl: 'data:image/jpeg;base64,XYZ' },
    });
  });
});
