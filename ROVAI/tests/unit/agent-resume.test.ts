import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockStorage: Record<string, unknown> = {};

vi.mock('../../src/background/agent/loop', () => ({
  AgentTask: {
    restore: vi.fn(async (taskId: string) => ({
      taskId,
      currentStep: 2,
      start: vi.fn(async () => 'done'),
    })),
  },
}));

vi.mock('../../src/background/llm/config', () => ({
  getLLMConfig: vi.fn(async () => ({ configured: true })),
}));

vi.mock('../../src/shared/logger', () => ({
  createScopedLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

import { resumeInterruptedTasks } from '../../src/background/agent/resume';
import { AgentTask } from '../../src/background/agent/loop';
import { state } from '../../src/background/state';

function cp(over: Record<string, unknown> = {}) {
  return {
    taskId: 't1',
    status: 'running',
    currentStep: 2,
    maxSteps: 30,
    initialPrompt: 'do it',
    messages: [],
    traces: [],
    savedAt: Date.now(),
    ...over,
  };
}

describe('resumeInterruptedTasks', () => {
  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    state.agentInstances.clear();
    vi.stubGlobal('chrome', {
      storage: {
        session: {
          get: vi.fn(async (key: string | null) =>
            key === null ? { ...mockStorage } : { [key]: mockStorage[key] },
          ),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(mockStorage, items)),
          remove: vi.fn(async (keys: string | string[]) => {
            for (const k of Array.isArray(keys) ? keys : [keys]) delete mockStorage[k];
          }),
        },
      },
      runtime: { getPlatformInfo: vi.fn((cb?: () => void) => cb?.()) },
    });
    vi.clearAllMocks();
  });

  it('resumes a running checkpointed task', async () => {
    mockStorage['checkpoint:t1'] = cp();
    const n = await resumeInterruptedTasks();
    expect(n).toBe(1);
    expect(AgentTask.restore).toHaveBeenCalledWith('t1', { slot: 'agent' });
    expect(state.agentInstances.has('t1')).toBe(true);
  });

  it('drops stale checkpoints instead of resuming', async () => {
    mockStorage['checkpoint:old'] = cp({ taskId: 'old', savedAt: Date.now() - 25 * 3600 * 1000 });
    const n = await resumeInterruptedTasks();
    expect(n).toBe(0);
    expect(AgentTask.restore).not.toHaveBeenCalled();
    expect(mockStorage['checkpoint:old']).toBeUndefined();
  });

  it('drops terminal checkpoints', async () => {
    mockStorage['checkpoint:done'] = cp({ taskId: 'done', status: 'done' });
    const n = await resumeInterruptedTasks();
    expect(n).toBe(0);
    expect(mockStorage['checkpoint:done']).toBeUndefined();
  });

  it('returns 0 with no checkpoints', async () => {
    expect(await resumeInterruptedTasks()).toBe(0);
  });
});
