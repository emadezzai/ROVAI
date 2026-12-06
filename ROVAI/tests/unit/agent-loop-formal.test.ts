import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockStream = vi.fn();
const mockExecuteTool = vi.fn();

vi.mock('../../src/shared/llm/stream', () => ({
  stream: (...args: unknown[]) => mockStream(...args),
}));

vi.mock('../../src/background/agent/executor', () => ({
  ToolExecutor: class {
    executeTool = (...args: unknown[]) => mockExecuteTool(...args);
  },
}));

vi.mock('../../src/background/agent/observation', () => ({
  OBSERVE_AFTER_TOOLS: new Set<string>(),
  captureBrowserObservation: vi.fn(async () => ({ blocks: [], readSucceeded: true })),
}));

vi.mock('../../src/background/agent/checkpoint', () => ({
  saveCheckpoint: vi.fn(async () => {}),
  restoreCheckpoint: vi.fn(async () => null),
}));

vi.mock('../../src/background/mcp/registry', () => ({
  mcpRegistry: { toolDefs: () => [] },
}));

vi.mock('../../src/shared/logger', () => ({
  createScopedLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

vi.mock('../../src/background/state', () => ({
  broadcast: vi.fn(),
  addTask: vi.fn(),
  getTask: vi.fn(),
}));

vi.mock('../../src/shared/storage/memories', () => ({
  getMemoriesBlock: vi.fn(async () => ''),
}));

vi.mock('../../src/background/handlers/overlay', () => ({
  startOverlay: vi.fn(async () => {}),
  stopOverlay: vi.fn(async () => {}),
  updateStatus: vi.fn(async () => {}),
}));

vi.mock('../../src/background/notify', () => ({
  notifyTaskDone: vi.fn(),
}));

vi.mock('../../src/background/capture/screenshot', () => ({
  captureVisibleTab: vi.fn(async () => null),
}));

vi.mock('../../src/shared/storage/settings', () => ({
  getSettings: vi.fn(async () => ({})),
}));

vi.mock('../../src/background/agent/task-tabs', () => ({
  taskTabTracker: { cleanup: vi.fn() },
}));

import { AgentController, shouldStop } from '../../src/background/agent/controller';
import { AgentTask } from '../../src/background/agent/loop';

describe('Formal verification: AgentController & AgentTask loop invariants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exhaustive BFS: AgentController + shouldStop invariants hold across all event sequences (depth <= 6)', () => {
    type ModelState = {
      paused: boolean;
      aborted: boolean;
      step: number;
      maxSteps: number;
      hasFatalError: boolean;
      requiresExplicitCompletion: boolean;
      completionVerified: boolean;
      hasToolCalls: boolean;
      isTaskCompleteTool: boolean;
    };

    const events = ['pause', 'resume', 'abort', 'step', 'verify_complete', 'fatal'] as const;
    const initial: ModelState = {
      paused: false,
      aborted: false,
      step: 0,
      maxSteps: 3,
      hasFatalError: false,
      requiresExplicitCompletion: true,
      completionVerified: false,
      hasToolCalls: true,
      isTaskCompleteTool: false,
    };

    const queue: Array<{ s: ModelState; trace: string[] }> = [{ s: initial, trace: [] }];
    const visited = new Set<string>();
    let statesChecked = 0;

    while (queue.length > 0) {
      const { s, trace } = queue.shift()!;
      const key = JSON.stringify(s);
      if (visited.has(key)) continue;
      visited.add(key);
      statesChecked++;

      // Check real AgentController + shouldStop against this state
      const ctrl = new AgentController();
      if (s.paused) ctrl.pause();
      if (s.aborted) ctrl.abort('test');

      expect(ctrl.isAborted, `trace=${trace.join('->')}`).toBe(s.aborted);
      // Note: abort() does not clear paused; waitIfPaused() must still unblock when aborted
      const decision = shouldStop({
        currentStep: s.step,
        maxSteps: s.maxSteps,
        isAborted: ctrl.isAborted,
        hasToolCalls: s.hasToolCalls,
        toolNames: s.isTaskCompleteTool ? ['task_complete'] : ['browser_act'],
        requiresExplicitCompletion: s.requiresExplicitCompletion,
        completionVerified: s.completionVerified,
        hasFatalError: s.hasFatalError,
      });

      if (s.aborted) {
        expect(decision).toEqual({ shouldStop: true, reason: 'aborted' });
      } else if (s.hasFatalError) {
        expect(decision).toEqual({ shouldStop: true, reason: 'fatal_error' });
      } else if (s.step >= s.maxSteps) {
        expect(decision).toEqual({ shouldStop: true, reason: 'max_steps' });
      } else if (s.isTaskCompleteTool && !s.completionVerified) {
        expect(decision).toEqual({ shouldStop: false, reason: 'missing_completion' });
      }

      if (trace.length >= 6) continue;

      for (const ev of events) {
        const next = { ...s };
        if (ev === 'pause') next.paused = true;
        if (ev === 'resume') next.paused = false;
        if (ev === 'abort') next.aborted = true;
        if (ev === 'step' && next.step < next.maxSteps) next.step++;
        if (ev === 'verify_complete') {
          next.isTaskCompleteTool = true;
          next.completionVerified = true;
        }
        if (ev === 'fatal') next.hasFatalError = true;
        queue.push({ s: next, trace: [...trace, ev] });
      }
    }

    expect(statesChecked).toBeGreaterThan(50);
  });

  it('Property 1 (NoToolWhilePaused): pause() during LLM stream must prevent executeTool() from running while paused', async () => {
    const task = new AgentTask({
      taskId: 'fv-pause',
      initialPrompt: 'click button',
      activeTabId: 1,
    });

    let executedWhilePaused = false;

    mockStream.mockImplementationOnce(async () => {
      // User clicks Pause while LLM response is streaming
      task.controller.pause();
      return {
        content: [
          { type: 'tool_use', id: 'tu-1', name: 'browser_act', input: { action: 'click' } },
        ],
      };
    });

    mockExecuteTool.mockImplementationOnce(async () => {
      if (task.controller.isPaused) {
        executedWhilePaused = true;
      }
      return { content: 'clicked', rawResult: { ok: true }, isError: false };
    });

    // Race runStep against a short timeout so a properly-blocking pause doesn't hang the test
    const status = await Promise.race([
      task.runStep().then(() => 'step_finished' as const),
      new Promise<'paused_waiting'>((resolve) => setTimeout(() => resolve('paused_waiting'), 50)),
    ]);

    // Unblock if it did pause cleanly
    task.controller.abort('cleanup');

    expect(executedWhilePaused).toBe(false);
    expect(status).toBe('paused_waiting');
  });

  it('Property 2 (HistoryToolCallsBalanced): abort() between tool calls in a step must not leave dangling tool_use blocks without tool_result', async () => {
    const task = new AgentTask({
      taskId: 'fv-abort-history',
      initialPrompt: 'two step action',
      activeTabId: 1,
    });

    mockStream.mockResolvedValueOnce({
      content: [
        { type: 'tool_use', id: 'tu-1', name: 'browser_act', input: { action: 'click' } },
        { type: 'tool_use', id: 'tu-2', name: 'browser_act', input: { action: 'type' } },
      ],
    });

    mockExecuteTool.mockImplementationOnce(async () => {
      // User clicks Stop/Abort after first tool finishes, before second tool runs
      task.controller.abort('user_cancelled');
      return { content: 'ok-1', rawResult: { ok: true }, isError: false };
    });

    await task.runStep();

    const toolUseIds: string[] = [];
    const toolResultIds: string[] = [];
    for (const msg of task.history.toAnthropicMessages()) {
      if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && typeof block === 'object') {
            if ('type' in block && block.type === 'tool_use' && 'id' in block) {
              toolUseIds.push(String(block.id));
            }
            if ('type' in block && block.type === 'tool_result' && 'tool_use_id' in block) {
              toolResultIds.push(String(block.tool_use_id));
            }
          }
        }
      }
    }

    expect(toolUseIds).toEqual(['tu-1', 'tu-2']);
    expect(toolResultIds).toEqual(toolUseIds);
  });
});
