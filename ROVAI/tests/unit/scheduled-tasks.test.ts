import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';

const agentBehavior = { shouldFail: false, calls: 0 };

vi.mock('../../src/background/agent/loop', () => ({
  AgentTask: vi.fn(function (this: { taskId: string; start: () => Promise<string> }, opts: { taskId: string }) {
    agentBehavior.calls += 1;
    this.taskId = opts.taskId;
    this.start = vi.fn(async () => {
      if (agentBehavior.shouldFail) throw new Error('Simulated agent error');
      return 'Summary complete';
    });
  }),
}));

vi.mock('../../src/background/llm/config', () => ({
  getLLMConfig: vi.fn(async () => ({ configured: true })),
}));

vi.mock('../../src/background/sidepanel', () => ({
  openSidePanelForTab: vi.fn(async () => {}),
}));

vi.mock('../../src/shared/logger', () => ({
  createScopedLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

const local: Record<string, unknown> = {};
const session: Record<string, unknown> = {};
const alarmsCreated: Array<{ name: string; when?: number; periodInMinutes?: number }> = [];
const notificationsCreated: Array<{ id: string; title: string; message: string }> = [];
let alarmHandler: ((alarm: { name: string }) => void) | null = null;
let notifClickHandler: ((id: string) => void) | null = null;

import {
  cancelScheduledTask,
  detectMissedSchedules,
  initScheduledTasks,
  listScheduledTasks,
  runScheduledTask,
  saveSchedule,
  scheduleTask,
} from '../../src/background/scheduled-tasks';
import { handleNotificationClick, initNotificationClicks, sanitizeScheduleBody } from '../../src/background/notify';
import { scheduleTaskHandler } from '../../src/background/tools/schedule-task';
import { listRuns } from '../../src/background/skills/runs';
import { state } from '../../src/background/state';
import { idbClear, STORES } from '../../src/shared/storage/idb';

describe('018 scheduled tasks & notifications', () => {
  beforeEach(async () => {
    await idbClear(STORES.skillRuns);
    for (const k of Object.keys(local)) delete local[k];
    for (const k of Object.keys(session)) delete session[k];
    alarmsCreated.length = 0;
    notificationsCreated.length = 0;
    alarmHandler = null;
    notifClickHandler = null;
    agentBehavior.shouldFail = false;
    agentBehavior.calls = 0;
    state.agentInstances.clear();

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string | null) =>
            key === null ? { ...local } : { [key]: local[key] },
          ),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(local, items)),
        },
        session: {
          get: vi.fn(async () => ({ ...session })),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(session, items)),
          remove: vi.fn(async (k: string) => { delete session[k]; }),
        },
      },
      alarms: {
        create: vi.fn(async (name: string, opts: { when?: number; periodInMinutes?: number }) => {
          alarmsCreated.push({ name, when: opts.when, periodInMinutes: opts.periodInMinutes });
        }),
        clear: vi.fn(async () => true),
        onAlarm: { addListener: vi.fn((fn: typeof alarmHandler) => { alarmHandler = fn; }) },
      },
      tabs: { query: vi.fn(async () => [{ id: 1 }]) },
      runtime: { getPlatformInfo: vi.fn(), sendMessage: vi.fn(async () => {}) },
      notifications: {
        create: vi.fn((id: string, opts: { title: string; message: string }) => {
          notificationsCreated.push({ id, title: opts.title, message: opts.message });
        }),
        clear: vi.fn(),
        onClicked: { addListener: vi.fn((fn: typeof notifClickHandler) => { notifClickHandler = fn; }) },
      },
    });
  });

  it('AC-01 & AC-07: creates one-shot alarm with nextRunAt and rejects <15 min intervals', async () => {
    const badMin = await saveSchedule({ prompt: 'too fast', recurrence: { kind: 'interval', minutes: 10 }, tz: 'UTC' });
    expect(badMin).toMatchObject({ error: expect.stringContaining('15 minutes') });
    expect(await listScheduledTasks()).toHaveLength(0);

    const badInt = await scheduleTask('x', 'fortnightly' as 'daily');
    expect(badInt).toMatchObject({ error: expect.stringContaining('interval') });

    const t = await scheduleTask('check mail', 'daily');
    expect(t).toMatchObject({ v: 2, prompt: 'check mail', interval: 'daily', enabled: true });
    expect(alarmsCreated[0].when).toBeGreaterThan(Date.now());
    expect(alarmsCreated[0].periodInMinutes).toBeUndefined();
    expect(await listScheduledTasks()).toHaveLength(1);
  });

  it('cancel removes task and clears alarm', async () => {
    const t = (await scheduleTask('check mail', 'hourly')) as { id: string };
    expect(await cancelScheduledTask(t.id)).toBe(true);
    expect(await listScheduledTasks()).toHaveLength(0);
    expect(await cancelScheduledTask('nope')).toBe(false);
  });

  it('AC-02: detectMissedSchedules emits ONE missed run record across weekend gap without constructing AgentTask', async () => {
    const created = await saveSchedule({
      prompt: 'Morning check',
      recurrence: { kind: 'daily', at: '09:00' },
      tz: 'UTC',
    });
    expect('id' in created).toBe(true);
    if (!('id' in created)) return;

    const threeDaysLater = created.createdAt + 3 * 86_400_000 + 3_600_000;
    const missedCount = await detectMissedSchedules(threeDaysLater);
    expect(missedCount).toBe(1);
    expect(agentBehavior.calls).toBe(0);

    const runs = await listRuns({ scheduleId: created.id });
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('missed');
  });

  it('AC-03: auto-pauses schedule after 3 failures and sends one paused notification', async () => {
    const s = await saveSchedule({ prompt: 'fail job', recurrence: { kind: 'daily', at: '09:00' }, tz: 'UTC' });
    if (!('id' in s)) throw new Error('failed');
    agentBehavior.shouldFail = true;

    await runScheduledTask(s);
    await runScheduledTask((await listScheduledTasks())[0]);
    expect(notificationsCreated).toHaveLength(0);
    await runScheduledTask((await listScheduledTasks())[0]);

    const after3 = (await listScheduledTasks())[0];
    expect(after3.enabled).toBe(false);
    expect(after3.failStreak).toBe(3);
    expect(notificationsCreated).toHaveLength(1);
    expect(notificationsCreated[0].title.toLowerCase()).toContain('paused');
  });

  it('AC-06: alarm triggers run, emits <=80-char lock-screen notification, and click sets pendingOpenResultsRunId', async () => {
    initScheduledTasks();
    initNotificationClicks();
    const s = (await scheduleTask('summarize news', 'daily')) as { id: string };
    expect(alarmHandler).not.toBeNull();
    expect(notifClickHandler).not.toBeNull();

    await alarmHandler!({ name: `sched:${s.id}` });
    await new Promise((r) => setTimeout(r, 25));

    expect(Array.from(state.agentInstances.keys()).some((k) => k.startsWith('run-'))).toBe(true);
    expect(notificationsCreated).toHaveLength(1);
    expect(notificationsCreated[0].id).toMatch(/^sched-run-/);
    expect(notificationsCreated[0].message.length).toBeLessThanOrEqual(80);
    expect(sanitizeScheduleBody('<b>Hi</b>   ' + 'x'.repeat(200))).toHaveLength(80);

    notifClickHandler!(notificationsCreated[0].id);
    await handleNotificationClick(notificationsCreated[0].id);
    expect(session.pendingOpenResultsRunId).toBe(notificationsCreated[0].id.replace('sched-run-', ''));
  });

  it('scheduleTaskHandler supports both legacy prompt+interval and new weekdays/at args', async () => {
    const ctx = { updateStatus: vi.fn(async () => {}) } as never;
    const legacy = await scheduleTaskHandler({ action: 'create', prompt: 'legacy check', interval: 'daily' }, ctx);
    expect(legacy).toMatchObject({ v: 2, prompt: 'legacy check' });

    const cal = await scheduleTaskHandler({ action: 'create', prompt: 'weekday brief', days: 'weekdays', at: '08:30' }, ctx);
    expect(cal).toMatchObject({ v: 2, recurrence: { kind: 'weekdays', at: '08:30' } });
  });
});
