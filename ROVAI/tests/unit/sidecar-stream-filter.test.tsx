import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../src/sidecar/App';
import { MSG } from '../../src/shared/ipc/types';

describe('006 sidecar conversationId stream filtering', () => {
  let container: HTMLDivElement;
  let portListeners: Array<(msg: unknown) => void> = [];

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    portListeners = [];

    const fakePort = {
      name: 'sidecar',
      postMessage: vi.fn(),
      disconnect: vi.fn(),
      onMessage: {
        addListener: (fn: (msg: unknown) => void) => portListeners.push(fn),
        removeListener: vi.fn(),
      },
      onDisconnect: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
      },
    };

    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: {
        id: 'test-ext',
        connect: vi.fn(() => fakePort),
        sendMessage: vi.fn(async () => ({ ok: true })),
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
        getURL: (p: string) => `chrome-extension://test-ext/${p}`,
        openOptionsPage: vi.fn(),
      },
      tabs: {
        query: vi.fn(async () => []),
      },
      storage: {
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    };
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  it('AC-01: drops stream events for another conversationId and accepts matching ones', async () => {
    const root = createRoot(container);
    root.render(<App />);
    await vi.waitFor(() => expect(portListeners.length).toBeGreaterThan(0), { timeout: 3000 });
    const emit = (msg: unknown) => portListeners.forEach((fn) => fn(msg));

    emit({ type: MSG.SIDECAR_READY, payload: { conversationId: 'conv-mine' } });
    await new Promise((r) => setTimeout(r, 50));

    // Foreign stream token must be ignored
    emit({
      type: MSG.ASSISTANT_TOKEN,
      conversationId: 'conv-other',
      token: 'FOREIGN_TOKEN_SHOULD_NOT_APPEAR',
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(container.textContent).not.toContain('FOREIGN_TOKEN_SHOULD_NOT_APPEAR');

    // Matching stream token is accepted
    emit({
      type: MSG.ASSISTANT_TOKEN,
      conversationId: 'conv-mine',
      token: 'MINE_TOKEN_VISIBLE',
    });
    await vi.waitFor(() => expect(container.textContent).toContain('MINE_TOKEN_VISIBLE'), {
      timeout: 3000,
    });

    root.unmount();
  });
});
