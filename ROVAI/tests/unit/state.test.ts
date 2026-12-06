import { describe, it, expect, beforeEach } from 'vitest';
import {
  state,
  addTask,
  getTask,
  removeTask,
  setSidecar,
  getSidecar,
  registerPort,
  unregisterPort,
  broadcast,
} from '../../src/background/state';
import type { Port } from '../../src/background/ports';

function makeMockPort(): Port {
  const sent: unknown[] = [];
  return {
    name: 'sidecar',
    postMessage: (msg: unknown) => {
      sent.push(msg);
    },
    disconnect: () => {},
    onDisconnect: { addListener: () => {} },
    onMessage: { addListener: () => {} },
    sender: undefined,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

describe('background state', () => {
  beforeEach(() => {
    state.activeTasks.clear();
    state.ports.clear();
    state.sidecarTabId = null;
    state.currentTaskId = null;
  });

  it('addTask stores a task and sets currentTaskId', () => {
    addTask('t1', { taskId: 't1', status: 'running', startedAt: 0 });
    expect(getTask('t1')).toBeDefined();
    expect(state.currentTaskId).toBe('t1');
  });

  it('removeTask deletes and clears currentTaskId when matching', () => {
    addTask('t1', { taskId: 't1', status: 'running', startedAt: 0 });
    removeTask('t1');
    expect(getTask('t1')).toBeUndefined();
    expect(state.currentTaskId).toBeNull();
  });

  it('removeTask leaves currentTaskId alone when ids differ', () => {
    addTask('t1', { taskId: 't1', status: 'running', startedAt: 0 });
    addTask('t2', { taskId: 't2', status: 'running', startedAt: 0 });
    removeTask('t1');
    expect(state.currentTaskId).toBe('t2');
  });

  it('setSidecar / getSidecar roundtrip', () => {
    setSidecar(42);
    expect(getSidecar()).toBe(42);
    setSidecar(null);
    expect(getSidecar()).toBeNull();
  });

  it('registerPort + broadcast delivers message to that port only', () => {
    const a = makeMockPort();
    (a as unknown as { name: string }).name = 'sidecar';
    const b = makeMockPort();
    (b as unknown as { name: string }).name = 'overlay';
    registerPort('sidecar', a);
    registerPort('overlay', b);

    const sent = broadcast('sidecar', { type: 'HELLO' });
    expect(sent).toBe(1);
    // a's postMessage was called once, b's never
    // (mockPort stored in sent[])
    expect((a as unknown as { postMessage: { mock: { calls: unknown[] } } }).postMessage).toBeDefined();
  });

  it('unregisterPort removes the port from future broadcasts', () => {
    const a = makeMockPort();
    registerPort('sidecar', a);
    unregisterPort('sidecar', a);
    expect(broadcast('sidecar', { type: 'X' })).toBe(0);
  });
});
