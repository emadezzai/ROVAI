import { describe, it, expect, beforeEach } from 'vitest';
import { TOOLS, register, get, execute, createToolContext } from '../../src/background/tools/index';

describe('9.T1 — File test: registry', () => {
  beforeEach(() => {
    // Ensure test tool is clean
    TOOLS.delete('test_echo_tool');
  });

  it('imports TOOLS and confirms it is a Map', () => {
    expect(TOOLS instanceof Map).toBe(true);
    expect(TOOLS.size).toBeGreaterThanOrEqual(14);
  });

  it('can register, get, and execute a tool', async () => {
    register(
      'test_echo_tool',
      {
        description: 'Test echo tool for registry test',
        input_schema: {
          type: 'object',
          properties: {
            text: { type: 'string' },
          },
          required: ['text'],
        },
      },
      async (args) => {
        return { echoed: args.text, success: true };
      },
    );

    const tool = get('test_echo_tool');
    expect(tool).toBeDefined();
    expect(tool?.definition.name).toBe('test_echo_tool');
    expect(tool?.definition.description).toBe('Test echo tool for registry test');

    const ctx = createToolContext({ taskId: 'test-task-1' });
    const result = await execute('test_echo_tool', { text: 'Hello ROVAI' }, ctx);
    expect(result).toEqual({ echoed: 'Hello ROVAI', success: true });
  });

  it('throws an error when attempting to execute an unknown tool', async () => {
    const ctx = createToolContext();
    await expect(execute('non_existent_tool_xyz', {}, ctx)).rejects.toThrow(
      'Unknown tool: non_existent_tool_xyz',
    );
  });
});
