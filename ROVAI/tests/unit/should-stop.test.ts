import { describe, it, expect } from 'vitest';
import { shouldStop } from '../../src/background/agent/controller';

describe('10.T3 — Unit test: shouldStop decision logic', () => {
  it('stops immediately when aborted', () => {
    const result = shouldStop({
      currentStep: 1,
      maxSteps: 30,
      isAborted: true,
      hasToolCalls: true,
      toolNames: ['browser_read'],
    });

    expect(result.shouldStop).toBe(true);
    expect(result.reason).toBe('aborted');
  });

  it('stops immediately on fatal error', () => {
    const result = shouldStop({
      currentStep: 2,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: true,
      hasFatalError: true,
    });

    expect(result.shouldStop).toBe(true);
    expect(result.reason).toBe('fatal_error');
  });

  it('stops when maxSteps limit is reached', () => {
    const result = shouldStop({
      currentStep: 30,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: true,
      toolNames: ['browser_read'],
    });

    expect(result.shouldStop).toBe(true);
    expect(result.reason).toBe('max_steps');
  });

  it('stops when completion tool (task_complete or finish_task) is called', () => {
    const result1 = shouldStop({
      currentStep: 3,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: true,
      toolNames: ['task_complete'],
    });
    expect(result1.shouldStop).toBe(true);
    expect(result1.reason).toBe('task_complete_tool');

    const result2 = shouldStop({
      currentStep: 4,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: true,
      toolNames: ['finish_task'],
    });
    expect(result2.shouldStop).toBe(true);
    expect(result2.reason).toBe('task_complete_tool');
  });

  it('stops when LLM generates final response without further tool calls', () => {
    const result = shouldStop({
      currentStep: 2,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: false,
      assistantText: 'Here is the summary of the GitHub repository.',
    });

    expect(result.shouldStop).toBe(true);
    expect(result.reason).toBe('no_tool_calls');
  });

  it('continues loop when there are ongoing tool calls below maxSteps', () => {
    const result = shouldStop({
      currentStep: 1,
      maxSteps: 30,
      isAborted: false,
      hasToolCalls: true,
      toolNames: ['search_history'],
    });

    expect(result.shouldStop).toBe(false);
    expect(result.reason).toBeUndefined();
  });
});
