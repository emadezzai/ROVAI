import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getRunDetail, recordRun, finishRun, runStats, type SkillRunRecord } from '../../src/background/skills/runs';
import { AgentTraceCollector } from '../../src/background/agent/trace';
import { idbClear, idbPut, STORES } from '../../src/shared/storage/idb';

describe('023 T-02 — runStats (AC-03) and getRunDetail joining traces (AC-02)', () => {
  beforeEach(async () => {
    await idbClear(STORES.skillRuns);
    await idbClear(STORES.traces);
    const mem: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (k: string) => ({ [k]: mem[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => Object.assign(mem, o)),
          remove: vi.fn(async (k: string) => { delete mem[k]; }),
        },
      },
    });
  });

  it('computes successRate strictly as succeeded/(succeeded+failed), ignoring stopped, plus median and 30d buckets', () => {
    const now = Date.UTC(2026, 10, 24, 12, 0, 0);
    const make = (id: string, status: SkillRunRecord['status'], ms: number, daysAgo = 0): SkillRunRecord => ({
      id,
      skillId: 'sk-1',
      trigger: 'slash',
      status,
      startedAt: now - daysAgo * 86_400_000,
      durationMs: ms,
    });
    // 4 ok, 1 fail, 1 stopped => 4 / (4 + 1) = 0.8 (80.0%)
    const runs = [
      make('r1', 'done', 100, 0),
      make('r2', 'done', 200, 0),
      make('r3', 'done', 300, 1),
      make('r4', 'done', 400, 2),
      make('r5', 'error', 500, 1),
      make('r6', 'stopped', 600, 0),
    ];

    const stats = runStats(runs, now);
    expect(stats.count).toBe(6);
    expect(stats.succeeded).toBe(4);
    expect(stats.failed).toBe(1);
    expect(stats.stopped).toBe(1);
    expect(stats.successRate).toBeCloseTo(0.8, 5);
    expect(stats.medianMs).toBe(350);
    expect(stats.daily).toHaveLength(30);
    expect(stats.daily.find((d) => d.failed > 0)?.failed).toBe(1);
  });

  it('getRunDetail joins AgentTraceCollector & IDB traces across run.taskIds', async () => {
    const rec = await recordRun({
      skillId: 'sk-trace',
      trigger: 'slash',
      taskIds: ['task-col-1', 'task-idb-2'],
    });
    await AgentTraceCollector.recordStep('task-col-1', {
      stepNumber: 1,
      thought: 'Read page',
      toolCalls: [{ name: 'browser_read', args: {}, result: 'ok' }],
      timestamp: Date.now(),
    } as never);
    await idbPut(STORES.traces, { id: 'tr-2', taskId: 'task-idb-2', stepNumber: 2, error: 'Missing node' });
    await finishRun(rec.id, { status: 'error', error: 'Missing node' });

    const detail = await getRunDetail(rec.id);
    expect(detail.run?.status).toBe('error');
    expect(detail.traces).toHaveLength(2);
  });
});
