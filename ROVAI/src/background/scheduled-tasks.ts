// Recurring & scheduled skills / agent tasks via chrome.alarms (one-shot re-armed to nextRunAt).

import { AgentTask } from './agent/loop';
import { addAgentInstance } from './state';
import { getLLMConfig } from './llm/config';
import { notifyTaskDone } from './notify';
import { runWorkflow } from './skills/workflow';
import { finishRun, recordRun } from './skills/runs';
import { createStaticSkillRuntime } from './skills/runtime';
import { matchesUrl } from '../shared/skills/match';
import { getSkill } from '../shared/skills/registry';
import { buildSystemPrompt } from '../shared/llm/prompts';
import {
  dueSince,
  formatRecurrence,
  localTimeZone,
  MIN_INTERVAL_MINUTES,
  nextRunAt,
  recurrenceFromLegacy,
  type RecurrenceSpec,
} from '../shared/schedules/recurrence';
import { createScopedLogger } from '../shared/logger';

const log = createScopedLogger('scheduled-tasks');

export const STORE_KEY = 'scheduledTasks';
export const ALARM_PREFIX = 'sched:';
export const QUEUE_SESSION_KEY = 'sched.queue';
export const MAX_CONCURRENT_RUNS = 2;
const FAIL_PAUSE_THRESHOLD = 3;

export type ScheduleTarget = 'background' | 'activeTab' | 'matchingTab';

export interface ScheduleNotifyPrefs {
  inbox: boolean;
  system: boolean;
  onlyOnChange: boolean;
}

export interface ScheduledTask {
  v?: 2;
  id: string;
  name?: string;
  skillId?: string;
  skillSlug?: string;
  prompt: string;
  inputs?: Record<string, string>;
  /** Preserved alongside `recurrence` for backwards compatibility / rollback. */
  interval?: 'hourly' | 'daily' | 'weekly';
  recurrence?: RecurrenceSpec;
  tz?: string;
  target?: ScheduleTarget;
  notify?: ScheduleNotifyPrefs;
  enabled: boolean;
  createdAt: number;
  lastRunAt?: number;
  nextRunAt?: number;
  lastHash?: string;
  failStreak?: number;
  pausedReason?: string;
}

export interface ScheduleRecordV2 extends ScheduledTask {
  v: 2;
  recurrence: RecurrenceSpec;
  tz: string;
  target: ScheduleTarget;
  notify: ScheduleNotifyPrefs;
}

const DEFAULT_NOTIFY: ScheduleNotifyPrefs = { inbox: true, system: true, onlyOnChange: false };

const INTERVAL_MINUTES: Record<'hourly' | 'daily' | 'weekly', number> = {
  hourly: 60,
  daily: 24 * 60,
  weekly: 7 * 24 * 60,
};

function quickHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/** Idempotent pure v1 -> v2 record migrator (`migrateV1(migrateV1(x)) == migrateV1(x)`). */
export function migrateV1(records: unknown[], tz = localTimeZone()): ScheduleRecordV2[] {
  if (!Array.isArray(records)) return [];
  const out: ScheduleRecordV2[] = [];
  for (const raw of records) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Partial<ScheduledTask>;
    if (typeof r.id !== 'string' || !r.id) continue;
    const interval = r.interval && INTERVAL_MINUTES[r.interval] ? r.interval : 'daily';
    const rec = r.recurrence ?? recurrenceFromLegacy(interval);
    const resolvedTz = typeof r.tz === 'string' && r.tz ? r.tz : tz;
    const notify: ScheduleNotifyPrefs = {
      inbox: r.notify?.inbox ?? true,
      system: r.notify?.system ?? true,
      onlyOnChange: r.notify?.onlyOnChange ?? false,
    };
    const migrated: ScheduleRecordV2 = {
      v: 2,
      id: r.id,
      ...(r.name !== undefined ? { name: r.name } : {}),
      ...(r.skillId !== undefined ? { skillId: r.skillId } : {}),
      ...(r.skillSlug !== undefined ? { skillSlug: r.skillSlug } : {}),
      prompt: typeof r.prompt === 'string' ? r.prompt : '',
      ...(r.inputs !== undefined ? { inputs: r.inputs } : {}),
      interval,
      recurrence: rec,
      tz: resolvedTz,
      target: r.target === 'activeTab' || r.target === 'matchingTab' ? r.target : 'background',
      notify,
      enabled: Boolean(r.enabled ?? true),
      createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
      ...(typeof r.lastRunAt === 'number' ? { lastRunAt: r.lastRunAt } : {}),
      ...(typeof r.nextRunAt === 'number' ? { nextRunAt: r.nextRunAt } : {}),
      ...(typeof r.lastHash === 'string' ? { lastHash: r.lastHash } : {}),
      ...(typeof r.failStreak === 'number' ? { failStreak: r.failStreak } : {}),
      ...(typeof r.pausedReason === 'string' ? { pausedReason: r.pausedReason } : {}),
    };
    out.push(migrated);
  }
  return out;
}

async function loadAll(): Promise<ScheduleRecordV2[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const res = await chrome.storage.local.get(STORE_KEY);
  const raw = res[STORE_KEY];
  return Array.isArray(raw) ? migrateV1(raw) : [];
}

async function saveAll(tasks: ScheduleRecordV2[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [STORE_KEY]: tasks });
}

async function armAlarm(task: ScheduleRecordV2, now = Date.now()): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.alarms) return;
  const name = `${ALARM_PREFIX}${task.id}`;
  if (!task.enabled) {
    await chrome.alarms.clear(name).catch(() => { });
    return;
  }
  const when = nextRunAt(task.recurrence, task.tz, now);
  task.nextRunAt = when;
  await chrome.alarms.create(name, { when });
}

export async function migrateScheduledTasks(): Promise<ScheduleRecordV2[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const res = await chrome.storage.local.get(STORE_KEY);
  const raw = res[STORE_KEY];
  if (!Array.isArray(raw)) return [];
  const migrated = migrateV1(raw);
  const changed = raw.some((item) => !item || typeof item !== 'object' || (item as ScheduledTask).v !== 2);
  if (changed) {
    await saveAll(migrated);
  }
  return migrated;
}

export interface SaveScheduleInput {
  id?: string;
  name?: string;
  skillId?: string;
  skillSlug?: string;
  prompt?: string;
  inputs?: Record<string, string>;
  recurrence: RecurrenceSpec;
  tz?: string;
  target?: ScheduleTarget;
  notify?: Partial<ScheduleNotifyPrefs>;
  enabled?: boolean;
}

export async function saveSchedule(input: SaveScheduleInput): Promise<ScheduleRecordV2 | { error: string }> {
  if (input.recurrence.kind === 'interval' && Number(input.recurrence.minutes) < MIN_INTERVAL_MINUTES) {
    return { error: `Interval must be at least ${MIN_INTERVAL_MINUTES} minutes.` };
  }

  let cleanPrompt = String(input.prompt ?? '').trim();
  let resolvedSkillId = input.skillId?.trim() || undefined;
  let resolvedSlug = input.skillSlug?.trim() || undefined;

  if (resolvedSkillId || resolvedSlug) {
    const skill = await getSkill(resolvedSkillId ?? resolvedSlug!).catch(() => null);
    if (!skill) return { error: `Skill not found: ${resolvedSkillId ?? resolvedSlug}` };
    resolvedSkillId = skill.id;
    resolvedSlug = skill.slug;
    if (!cleanPrompt) cleanPrompt = `Run /${skill.slug}`;
    for (const arg of skill.args ?? []) {
      if (arg.required && !String(input.inputs?.[arg.name] ?? '').trim()) {
        return { error: `Missing required input: ${arg.name}` };
      }
    }
  } else if (!cleanPrompt) {
    return { error: 'prompt or skillId is required' };
  }

  const all = await loadAll();
  const tz = input.tz?.trim() || localTimeZone();
  const now = Date.now();
  const existingIdx = input.id ? all.findIndex((t) => t.id === input.id) : -1;
  const legacyInterval: 'hourly' | 'daily' | 'weekly' =
    input.recurrence.kind === 'interval'
      ? 'hourly'
      : input.recurrence.kind === 'weekly'
        ? 'weekly'
        : 'daily';

  const nextRec: ScheduleRecordV2 = {
    ...(existingIdx >= 0 ? all[existingIdx] : {}),
    v: 2,
    id: existingIdx >= 0 ? all[existingIdx].id : `sched-${now}-${Math.random().toString(36).slice(2, 6)}`,
    ...(input.name !== undefined ? { name: input.name.trim() || undefined } : {}),
    skillId: resolvedSkillId,
    skillSlug: resolvedSlug,
    prompt: cleanPrompt,
    inputs: input.inputs,
    interval: legacyInterval,
    recurrence: input.recurrence,
    tz,
    target: input.target ?? 'background',
    notify: { ...DEFAULT_NOTIFY, ...input.notify },
    enabled: input.enabled ?? (existingIdx >= 0 ? all[existingIdx].enabled : true),
    createdAt: existingIdx >= 0 ? all[existingIdx].createdAt : now,
    failStreak: input.enabled ? 0 : existingIdx >= 0 ? all[existingIdx].failStreak : 0,
    ...(input.enabled ? { pausedReason: undefined } : {}),
  };

  await armAlarm(nextRec, now);
  if (existingIdx >= 0) all[existingIdx] = nextRec;
  else all.push(nextRec);
  await saveAll(all);
  log.info(`Saved schedule ${nextRec.id} (${formatRecurrence(nextRec.recurrence, nextRec.tz)})`);
  return nextRec;
}

export async function scheduleTask(
  prompt: string,
  interval: 'hourly' | 'daily' | 'weekly',
): Promise<ScheduleRecordV2 | { error: string }> {
  const clean = prompt.trim();
  if (!clean) return { error: 'prompt is required' };
  if (!INTERVAL_MINUTES[interval]) return { error: `unknown interval: ${interval}` };
  return saveSchedule({
    prompt: clean,
    recurrence: recurrenceFromLegacy(interval),
    tz: localTimeZone(),
  });
}

export async function cancelScheduledTask(id: string): Promise<boolean> {
  const all = await loadAll();
  const next = all.filter((t) => t.id !== id);
  if (next.length === all.length) return false;
  await saveAll(next);
  if (typeof chrome !== 'undefined' && chrome.alarms) {
    await chrome.alarms.clear(`${ALARM_PREFIX}${id}`).catch(() => { });
  }
  return true;
}

export async function setScheduledTaskEnabled(id: string, enabled: boolean): Promise<boolean> {
  const all = await loadAll();
  const task = all.find((t) => t.id === id);
  if (!task) return false;
  task.enabled = enabled;
  if (enabled) {
    task.failStreak = 0;
    task.pausedReason = undefined;
  }
  await armAlarm(task, Date.now());
  await saveAll(all);
  return true;
}

export async function updateScheduledTask(
  id: string,
  patch: Partial<SaveScheduleInput>,
): Promise<ScheduleRecordV2 | { error: string }> {
  const all = await loadAll();
  const task = all.find((t) => t.id === id);
  if (!task) return { error: 'task not found' };
  return saveSchedule({
    id: task.id,
    name: patch.name ?? task.name,
    skillId: patch.skillId ?? task.skillId,
    skillSlug: patch.skillSlug ?? task.skillSlug,
    prompt: patch.prompt ?? task.prompt,
    inputs: patch.inputs ?? task.inputs,
    recurrence: patch.recurrence ?? task.recurrence,
    tz: patch.tz ?? task.tz,
    target: patch.target ?? task.target,
    notify: patch.notify ?? task.notify,
    enabled: patch.enabled ?? task.enabled,
  });
}

export async function listScheduledTasks(): Promise<ScheduleRecordV2[]> {
  return loadAll();
}

export async function detectMissedSchedules(now = Date.now()): Promise<number> {
  const all = await loadAll();
  let missedTotal = 0;
  let dirty = false;

  for (const s of all) {
    if (!s.enabled) continue;
    const anchor = s.lastRunAt ?? s.createdAt;
    const due = dueSince(s.recurrence, s.tz, anchor, now);
    if (due.length > 0) {
      missedTotal += 1;
      await recordRun({
        skillId: s.skillId || 'prompt',
        skillSlug: s.skillSlug,
        skillName: s.name || s.skillSlug || s.prompt.slice(0, 32),
        scheduleId: s.id,
        trigger: 'schedule',
        status: 'missed',
        startedAt: now,
        finishedAt: now,
        summary: `Missed ${due.length} scheduled run(s) while browser was closed`,
        unread: s.notify.inbox,
      });
      s.lastRunAt = now;
      dirty = true;
    }
    await armAlarm(s, now);
  }

  if (dirty) await saveAll(all);
  return missedTotal;
}

// --- Concurrency queue (max 2 active) persisted across SW restarts ---
let activeCount = 0;
const runQueue: string[] = [];

async function saveQueueSession(): Promise<void> {
  await chrome.storage?.session?.set?.({ [QUEUE_SESSION_KEY]: [...runQueue] }).catch(() => { });
}

async function resolveTargetTab(
  target: ScheduleTarget,
  skillMatches?: string[],
): Promise<{ tabId: number | null; createdTabId: number | null }> {
  if (typeof chrome === 'undefined' || !chrome.tabs) return { tabId: null, createdTabId: null };

  if (target === 'matchingTab' && skillMatches && skillMatches.length > 0) {
    const tabs = await chrome.tabs.query({}).catch(() => [] as chrome.tabs.Tab[]);
    const fakeSkill = { matches: skillMatches, excludeMatches: [] as string[] };
    const found = tabs.find((t) => t.id != null && t.url && matchesUrl(fakeSkill, t.url).match);
    if (found?.id != null) return { tabId: found.id, createdTabId: null };
  } else if (target === 'activeTab') {
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
    if (active?.id != null) return { tabId: active.id, createdTabId: null };
  }

  // Fallback / background target: minimized window so it never steals focus
  if (chrome.windows?.create) {
    const win = await chrome.windows
      .create({ url: 'about:blank', state: 'minimized', focused: false })
      .catch(() => null);
    const createdTabId = win?.tabs?.[0]?.id ?? null;
    if (createdTabId != null) return { tabId: createdTabId, createdTabId };
  }

  const [fallback] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  return { tabId: fallback?.id ?? null, createdTabId: null };
}

export async function runScheduledTask(task: ScheduleRecordV2): Promise<void> {
  const runRec = await recordRun({
    skillId: task.skillId || 'prompt',
    skillSlug: task.skillSlug,
    skillName: task.name || task.skillSlug || task.prompt.slice(0, 32),
    scheduleId: task.id,
    trigger: 'schedule',
    status: 'running',
  });

  const skill = task.skillId ? await getSkill(task.skillId).catch(() => null) : null;
  let createdTabId: number | null = null;
  let resultSummary = 'Completed scheduled run';
  let runError: string | undefined;

  try {
    const config = await getLLMConfig().catch(() => null);
    if (!config?.configured && !(skill?.kind === 'workflow' && skill.steps.every((s) => s.type === 'open' || s.type === 'approval'))) {
      throw new Error('No AI provider configured');
    }

    const resolved = await resolveTargetTab(task.target, skill?.matches);
    createdTabId = resolved.createdTabId;

    if (skill?.kind === 'workflow') {
      const wfRes = await runWorkflow(skill, {
        runId: runRec.id,
        scheduleId: task.id,
        tabId: resolved.tabId,
        inputs: task.inputs,
        conversationId: `sched:${runRec.id}`,
        trigger: 'schedule',
      }).done;
      if (wfRes.status === 'failed') {
        throw new Error(wfRes.failedStep?.error || 'Workflow step failed');
      }
      if (wfRes.status === 'stopped') {
        resultSummary = 'Stopped before completion';
      } else {
        const keys = Object.keys(wfRes.outputs || {});
        resultSummary = keys.length > 0 ? `Completed (${keys.join(', ')})` : `Completed ${skill.name}`;
      }
    } else {
      const taskId = runRec.id;
      const sysPrompt = skill
        ? `${buildSystemPrompt({ mode: 'agent' })}\n\n<active_skill name="${skill.name}" slug="${skill.slug}">\n${skill.instructions}\n</active_skill>`
        : undefined;
      let doneText = '';
      const agent = new AgentTask({
        taskId,
        initialPrompt: task.prompt,
        slot: 'agent',
        maxSteps: 30,
        activeTabId: resolved.tabId ?? undefined,
        systemPrompt: sysPrompt,
        skillRuntime: skill ? createStaticSkillRuntime(skill) : undefined,
        sink: (ev) => {
          if (ev.type === 'done' && ev.text) doneText = ev.text;
        },
      });
      addAgentInstance(taskId, agent);
      const output = await agent.start();
      const rawOut = typeof output === 'string' && output.trim() ? output : doneText;
      resultSummary = (rawOut.trim() || `Completed ${skill?.name || 'scheduled task'}`).slice(0, 80);
    }
  } catch (err) {
    runError = err instanceof Error ? err.message : String(err);
    log.error(`Scheduled task ${task.id} failed:`, err);
  } finally {
    if (createdTabId != null && typeof chrome !== 'undefined' && chrome.tabs?.remove) {
      await chrome.tabs.remove(createdTabId).catch(() => { });
    }
  }

  const all = await loadAll();
  const rec = all.find((t) => t.id === task.id);
  const now = Date.now();
  const titleBase = task.name || skill?.name || 'Scheduled task';

  if (runError) {
    await finishRun(runRec.id, { status: 'error', summary: runError.slice(0, 80), error: runError, unread: task.notify.inbox });
    if (rec) {
      rec.lastRunAt = now;
      rec.failStreak = (rec.failStreak ?? 0) + 1;
      if (rec.failStreak >= FAIL_PAUSE_THRESHOLD) {
        rec.enabled = false;
        rec.pausedReason = `Paused after ${FAIL_PAUSE_THRESHOLD} failures: ${runError.slice(0, 60)}`;
        await chrome.alarms?.clear(`${ALARM_PREFIX}${rec.id}`).catch(() => { });
        notifyTaskDone({
          taskId: rec.id,
          runId: runRec.id,
          title: `${titleBase} paused`,
          body: `Paused after ${FAIL_PAUSE_THRESHOLD} failures. Open Results to review.`,
          ok: false,
        });
      } else {
        await armAlarm(rec, now);
      }
      await saveAll(all);
    }
    return;
  }

  const hash = quickHash(resultSummary);
  const changed = !rec?.lastHash || rec.lastHash !== hash;
  await finishRun(runRec.id, { status: 'done', summary: resultSummary.slice(0, 80), unread: task.notify.inbox });

  if (rec) {
    rec.lastRunAt = now;
    rec.lastHash = hash;
    rec.failStreak = 0;
    rec.pausedReason = undefined;
    await armAlarm(rec, now);
    await saveAll(all);
  }

  if (task.notify.system && (!task.notify.onlyOnChange || changed)) {
    notifyTaskDone({
      taskId: task.id,
      runId: runRec.id,
      title: `${titleBase} finished`,
      body: resultSummary,
      ok: true,
    });
  }
}

async function pumpQueue(): Promise<void> {
  while (activeCount < MAX_CONCURRENT_RUNS && runQueue.length > 0) {
    const nextId = runQueue.shift()!;
    await saveQueueSession();
    const all = await loadAll();
    const task = all.find((t) => t.id === nextId);
    if (!task?.enabled) continue;
    activeCount += 1;
    void runScheduledTask(task).finally(() => {
      activeCount -= 1;
      void pumpQueue();
    });
  }
}

export async function enqueueScheduleRun(id: string): Promise<void> {
  if (!runQueue.includes(id)) {
    runQueue.push(id);
    await saveQueueSession();
  }
  await pumpQueue();
}

export async function runScheduledTaskNow(id: string): Promise<{ ok: boolean; error?: string }> {
  const all = await loadAll();
  const task = all.find((t) => t.id === id);
  if (!task) return { ok: false, error: 'task not found' };
  void runScheduledTask(task);
  return { ok: true };
}

export function initScheduledTasks(): void {
  if (typeof chrome === 'undefined' || !chrome.alarms?.onAlarm) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (!alarm.name.startsWith(ALARM_PREFIX)) return;
    const id = alarm.name.slice(ALARM_PREFIX.length);
    void enqueueScheduleRun(id);
  });
}
