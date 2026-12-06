import { describe, it, expect } from 'vitest';
import { shouldStop } from '../../src/background/agent/controller';
import { taskCompleteHandler } from '../../src/background/tools/task-complete';

const context = { taskId: 'test', activeTabId: 1 } as never;

describe('agent orchestration contracts', () => {
  it('does not stop an explicit-completion agent before verification', () => {
    expect(
      shouldStop({
        currentStep: 1,
        maxSteps: 10,
        isAborted: false,
        hasToolCalls: true,
        toolNames: ['task_complete'],
        requiresExplicitCompletion: true,
        completionVerified: false,
      }),
    ).toEqual({ shouldStop: false, reason: 'missing_completion' });
  });

  it('stops only after task_complete has a verified completion contract', () => {
    expect(
      shouldStop({
        currentStep: 1,
        maxSteps: 10,
        isAborted: false,
        hasToolCalls: true,
        toolNames: ['task_complete'],
        requiresExplicitCompletion: true,
        completionVerified: true,
      }),
    ).toEqual({ shouldStop: true, reason: 'task_complete_tool' });
  });

  it('rejects an empty completion summary', async () => {
    await expect(taskCompleteHandler({}, context)).resolves.toMatchObject({ ok: false, complete: false });
  });
});
