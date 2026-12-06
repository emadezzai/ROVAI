import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TaskTabTracker } from '../../src/background/agent/task-tabs';
import { tabManager } from '../../src/background/tabs/manager';

describe('11.Unit — TaskTabTracker', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('tracks, retrieves, untracks, and closes task tabs', async () => {
    const closeSpy = vi.spyOn(tabManager, 'closeTabs').mockResolvedValue(undefined);
    const tracker = new TaskTabTracker();

    tracker.trackTab('task-1', 101);
    tracker.trackTab('task-1', 102);
    expect(tracker.getTabs('task-1')).toEqual([101, 102]);

    tracker.untrackTab('task-1', 101);
    expect(tracker.getTabs('task-1')).toEqual([102]);

    await tracker.closeAll('task-1');
    expect(closeSpy).toHaveBeenCalledWith([102]);
    expect(tracker.getTabs('task-1')).toEqual([]);
  });

  it('handles onTaskAbort and onTaskComplete with options', async () => {
    const closeSpy = vi.spyOn(tabManager, 'closeTabs').mockResolvedValue(undefined);
    const tracker = new TaskTabTracker();

    tracker.trackTab('task-abort', 201);
    await tracker.onTaskAbort('task-abort', true);
    expect(closeSpy).toHaveBeenCalledWith([201]);

    tracker.trackTab('task-complete', 202);
    await tracker.onTaskComplete('task-complete', false);
    expect(tracker.getTabs('task-complete')).toEqual([]);
  });
});
