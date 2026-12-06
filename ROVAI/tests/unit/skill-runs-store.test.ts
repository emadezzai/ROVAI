import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DB_VERSION, idbClear, idbPut, idbGet, idbGetAllByIndex, STORES } from '../../src/shared/storage/idb';
import {
  finishRun,
  listRuns,
  markAllScheduleRunsRead,
  recordRun,
  RUN_HISTORY_STORAGE_KEY,
} from '../../src/background/skills/runs';

describe('018 T-02 — IDB v5 skillRuns store, indexes, and 200-per-schedule retention', () => {
  beforeEach(async () => {
    await idbClear(STORES.skillRuns);
    await idbClear(STORES.conversations);
  });

  it('uses DB_VERSION >= 5 while preserving existing stores and recording/finishing runs', async () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(5);
    await idbPut(STORES.conversations, { id: 'conv-keep', title: 'Kept', updatedAt: 1 });
    expect((await idbGet<{ title: string }>(STORES.conversations, 'conv-keep'))?.title).toBe('Kept');

    const started = await recordRun({
      skillId: 'sk-brief',
      skillSlug: 'morning-brief',
      skillName: 'Morning Brief',
      scheduleId: 'sched-1',
      trigger: 'schedule',
      status: 'running',
    });
    expect(started.status).toBe('running');

    const finished = await finishRun(started.id, {
      status: 'done',
      summary: '3 headlines collected',
    });
    expect(finished?.status).toBe('done');
    expect(finished?.unread).toBe(true);

    const bySched = await listRuns({ scheduleId: 'sched-1' });
    expect(bySched).toHaveLength(1);
    expect(bySched[0].summary).toBe('3 headlines collected');

    await markAllScheduleRunsRead();
    expect((await listRuns({ skillId: 'sk-brief' }))[0].unread).toBe(false);
  });

  it('caps stored runs at 200 per scheduleId on insert', async () => {
    const base = Date.now() - 300_000;
    for (let i = 0; i < 205; i++) {
      await recordRun({
        id: `run-${String(i).padStart(3, '0')}`,
        skillId: 'sk-loop',
        scheduleId: 'sched-cap',
        trigger: 'schedule',
        status: 'done',
        startedAt: base + i * 1000,
        finishedAt: base + i * 1000 + 100,
      });
    }
    const remaining = await listRuns({ scheduleId: 'sched-cap' });
    expect(remaining).toHaveLength(200);
    expect(remaining.some((r) => r.id === 'run-000')).toBe(false);
    expect(remaining.some((r) => r.id === 'run-204')).toBe(true);
  });

  it('023 AC-06 & AC-07: privacy toggle strips details and retention prunes old traces', async () => {
    const localMap: Record<string, unknown> = {
      [RUN_HISTORY_STORAGE_KEY]: false,
      'traces:tid-old': [{ stepNumber: 1 }],
    };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (k: string) => ({ [k]: localMap[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => Object.assign(localMap, o)),
          remove: vi.fn(async (k: string) => { delete localMap[k]; }),
        },
      },
    });

    const minRec = await recordRun({
      skillId: 'sk-priv',
      trigger: 'slash',
      inputs: { secret: '123' },
      outputPreview: 'Should be stripped',
      taskIds: ['tid-priv'],
      conversationId: 'conv-priv',
    });
    const fin = await finishRun(minRec.id, {
      status: 'done',
      outputPreview: 'Also stripped',
      usage: { inTokens: 50, outTokens: 10 },
    });
    expect(fin?.inputs).toBeUndefined();
    expect(fin?.outputPreview).toBeUndefined();
    expect(fin?.taskIds).toBeUndefined();
    expect(fin?.usage).toBeUndefined();
    expect(fin?.status).toBe('done');

    // Re-enable history and test 90-day / 200-cap pruning deletes orphaned traces
    localMap[RUN_HISTORY_STORAGE_KEY] = true;
    await idbClear(STORES.traces);
    await idbPut(STORES.traces, { id: 'tr-old', taskId: 'tid-old', stepNumber: 1 });
    await recordRun({
      id: 'run-ancient',
      skillId: 'sk-ret',
      trigger: 'agent',
      status: 'done',
      taskIds: ['tid-old'],
      startedAt: Date.now() - 95 * 86_400_000,
    });
    await recordRun({
      id: 'run-fresh',
      skillId: 'sk-ret',
      trigger: 'agent',
      status: 'done',
      startedAt: Date.now(),
    });
    expect(await idbGetAllByIndex(STORES.traces, 'taskId', 'tid-old')).toHaveLength(0);
    expect(localMap['traces:tid-old']).toBeUndefined();
  });
});
