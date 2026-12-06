import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CDPSession, getOrCreateCDPSession, detachTabDebugger } from '../../src/background/capture/debugger';

describe('12.T1 — CDP Wrapper (CDPSession)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('attaches debugger, sends commands, and detaches cleanly', async () => {
    const attachSpy = vi.fn().mockResolvedValue(undefined);
    const detachSpy = vi.fn().mockResolvedValue(undefined);
    const sendSpy = vi.fn().mockResolvedValue({ result: 'ok', root: { nodeId: 1 } });

    (globalThis as any).chrome = {
      debugger: {
        attach: attachSpy,
        detach: detachSpy,
        sendCommand: sendSpy,
      },
    };

    const session = new CDPSession(123);
    expect(session.attached).toBe(false);

    await session.attach();
    expect(attachSpy).toHaveBeenCalledWith({ tabId: 123 }, '1.3');
    expect(session.attached).toBe(true);

    const res = await session.send('DOM.getDocument', { depth: 1 });
    expect(sendSpy).toHaveBeenCalledWith({ tabId: 123 }, 'DOM.getDocument', { depth: 1 });
    expect((res.root as { nodeId: number }).nodeId).toBe(1);

    await session.detach();
    expect(detachSpy).toHaveBeenCalledWith({ tabId: 123 });
    expect(session.attached).toBe(false);
  });

  it('tolerates already attached debugger error without throwing', async () => {
    (globalThis as any).chrome = {
      debugger: {
        attach: vi.fn().mockRejectedValue(new Error('Already attached to tab 555')),
        detach: vi.fn().mockResolvedValue(undefined),
        sendCommand: vi.fn().mockResolvedValue({}),
      },
    };

    const session = new CDPSession(555);
    await expect(session.attach()).resolves.toBeUndefined();
    expect(session.attached).toBe(true);
  });

  it('re-attaches if command fails with Debugger is not attached', async () => {
    let callCount = 0;
    const sendSpy = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return Promise.reject(new Error('Debugger is not attached to that target'));
      }
      return Promise.resolve({ data: 'recovered' });
    });

    const attachSpy = vi.fn().mockResolvedValue(undefined);

    (globalThis as any).chrome = {
      debugger: {
        attach: attachSpy,
        detach: vi.fn().mockResolvedValue(undefined),
        sendCommand: sendSpy,
      },
    };

    const session = new CDPSession(777);
    const result = await session.send('Page.captureScreenshot');
    expect(result.data).toBe('recovered');
    expect(attachSpy).toHaveBeenCalledTimes(2);
  });

  it('manages sessions via getOrCreateCDPSession and detachTabDebugger', async () => {
    (globalThis as any).chrome = {
      debugger: {
        attach: vi.fn().mockResolvedValue(undefined),
        detach: vi.fn().mockResolvedValue(undefined),
        sendCommand: vi.fn().mockResolvedValue({}),
      },
    };

    const s1 = getOrCreateCDPSession(888);
    const s2 = getOrCreateCDPSession(888);
    expect(s1).toBe(s2);

    await detachTabDebugger(888);
    expect(s1.attached).toBe(false);
  });
});
