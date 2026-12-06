import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ToolExecutor } from '../../src/background/agent/executor';

describe('010 AgentTask options & executor allowlist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('AC-02: ToolExecutor rejects mutating tool when not in allowedTools set', async () => {
    const exec = new ToolExecutor(
      { taskId: 't-ro', activeTabId: 1 },
      new Set(['browser_read', 'task_complete']),
    );
    const res = await exec.executeTool({
      id: 'tc-1',
      name: 'browser_act',
      args: { action: 'click', target: 'Submit' },
    });
    expect(res.isError).toBe(true);
    expect(res.content).toContain('not permitted');
  });
});
