import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MSG } from '../../src/shared/ipc/types';

const { stopOverlay, broadcast } = vi.hoisted(() => ({
  stopOverlay: vi.fn().mockResolvedValue({ ok: true }),
  broadcast: vi.fn(),
}));

vi.mock('../../src/background/handlers/overlay', () => ({ stopOverlay }));
vi.mock('../../src/background/state', () => ({
  state: { agentInstances: new Map([['task-live', {}]]) },
  broadcast,
}));

import * as streams from '../../src/background/chat/streams';
import {
  recoverRuntime,
  consumeInterrupted,
  _resetForTests,
} from '../../src/background/recovery';

describe('009 background/recovery', () => {
  let store: Record<string, unknown> = {};

  beforeEach(() => {
    store = {};
    vi.clearAllMocks();
    streams._resetForTests();
    _resetForTests();
    (globalThis as unknown as { chrome: unknown }).chrome = {
      storage: {
        session: {
          get: vi.fn(async () => ({ ...store })),
          set: vi.fn(async (obj: Record<string, unknown>) => Object.assign(store, obj)),
          remove: vi.fn(async (key: string) => {
            delete store[key];
          }),
        },
      },
    };
  });

  it('AC-02 & AC-03: clears orphan overlays, keeps owned overlays, and marks interrupted chats', async () => {
    streams.start('conv-live');
    store['overlay:101'] = { owner: 'dead-conv', createdAt: 1 };
    store['overlay:102'] = { owner: 'conv-live', createdAt: 1 };
    store['overlay:103'] = { owner: 'task-live', createdAt: 1 };
    store['inflight:conv-dead'] = { startedAt: 1, tabId: 101 };

    const res = await recoverRuntime();
    expect(res).toEqual({ clearedOverlays: 1, interruptedChats: 1 });
    expect(stopOverlay).toHaveBeenCalledTimes(1);
    expect(stopOverlay).toHaveBeenCalledWith(101);
    expect(store['overlay:101']).toBeUndefined();
    expect(store['overlay:102']).toBeDefined();
    expect(store['overlay:103']).toBeDefined();
    expect(store['inflight:conv-dead']).toBeUndefined();

    expect(broadcast).toHaveBeenCalledWith(
      'sidecar',
      expect.objectContaining({
        type: MSG.ERROR,
        conversationId: 'conv-dead',
        payload: expect.objectContaining({ code: 'interrupted' }),
      }),
    );
    expect(consumeInterrupted('conv-dead')).toBe(true);
  });
});
