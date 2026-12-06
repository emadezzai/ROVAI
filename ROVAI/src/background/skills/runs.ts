import {
  idbDelete,
  idbDeleteByIndex,
  idbGet,
  idbGetAll,
  idbGetAllByIndex,
  idbPut,
  STORES,
} from '../../shared/storage/idb';
import {
  getRun,
  getRunDetail,
  listRuns,
  runStats,
  type RunDailyBucket,
  type SkillRunRecord,
  type SkillRunStats,
  type SkillRunStatus,
  type SkillRunTrigger,
  type SkillRunUsage,
} from '../../shared/skills/runs-view';
import { latestVersionNumber } from '../../shared/skills/versions';
import { AgentTraceCollector } from '../agent/trace';

export {
  getRun,
  getRunDetail,
  listRuns,
  runStats,
  type RunDailyBucket,
  type SkillRunRecord,
  type SkillRunStats,
  type SkillRunStatus,
  type SkillRunTrigger,
  type SkillRunUsage,
};

export const RUN_HISTORY_STORAGE_KEY = 'skills.runHistory';
const MAX_RUNS_PER_SCHEDULE = 200;
const MAX_RUNS_PER_SKILL = 200;
const RETENTION_MS = 90 * 86_400_000;
const OUTPUT_PREVIEW_CAP = 2048;

export async function isRunHistoryEnabled(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return true;
  try {
    const res = await chrome.storage.local.get(RUN_HISTORY_STORAGE_KEY);
    return res?.[RUN_HISTORY_STORAGE_KEY] !== false;
  } catch {
    return true;
  }
}

function capPreview(raw?: string): string | undefined {
  if (!raw) return undefined;
  return raw.slice(0, OUTPUT_PREVIEW_CAP);
}

async function deleteTracesIfOrphaned(taskIds: string[], excludeRunId: string): Promise<void> {
  if (taskIds.length === 0) return;
  const remaining = await idbGetAll<SkillRunRecord>(STORES.skillRuns).catch(() => []);
  const referenced = new Set<string>();
  for (const r of remaining) {
    if (r.id === excludeRunId) continue;
    for (const tid of r.taskIds ?? []) referenced.add(tid);
  }
  for (const tid of taskIds) {
    if (referenced.has(tid)) continue;
    await idbDeleteByIndex(STORES.traces, 'taskId', tid).catch(() => { });
    await chrome.storage?.local?.remove?.(`traces:${tid}`).catch(() => { });
  }
}

async function enforceRetention(skillId: string, scheduleId?: string, now = Date.now()): Promise<void> {
  const bySkill = await idbGetAllByIndex<SkillRunRecord>(STORES.skillRuns, 'skillId', skillId).catch(() => []);
  const expiredOrOverflow = new Map<string, SkillRunRecord>();

  const cutoff = now - RETENTION_MS;
  const fresh: SkillRunRecord[] = [];
  for (const r of bySkill) {
    if (r.startedAt < cutoff) expiredOrOverflow.set(r.id, r);
    else fresh.push(r);
  }
  if (fresh.length > MAX_RUNS_PER_SKILL) {
    const sorted = fresh.sort((a, b) => a.startedAt - b.startedAt);
    for (const r of sorted.slice(0, sorted.length - MAX_RUNS_PER_SKILL)) {
      expiredOrOverflow.set(r.id, r);
    }
  }

  if (scheduleId) {
    const bySched = await idbGetAllByIndex<SkillRunRecord>(STORES.skillRuns, 'scheduleId', scheduleId).catch(() => []);
    if (bySched.length > MAX_RUNS_PER_SCHEDULE) {
      const sorted = bySched.sort((a, b) => a.startedAt - b.startedAt);
      for (const r of sorted.slice(0, sorted.length - MAX_RUNS_PER_SCHEDULE)) {
        expiredOrOverflow.set(r.id, r);
      }
    }
  }

  for (const victim of expiredOrOverflow.values()) {
    await idbDelete(STORES.skillRuns, victim.id).catch(() => { });
    await deleteTracesIfOrphaned(victim.taskIds ?? [], victim.id);
  }
}

export async function recordRun(input: {
  id?: string;
  skillId: string;
  skillSlug?: string;
  skillName?: string;
  version?: number;
  scheduleId?: string;
  approvalId?: string;
  conversationId?: string;
  taskIds?: string[];
  inputs?: Record<string, unknown>;
  outputPreview?: string;
  model?: string;
  trigger: SkillRunTrigger;
  status?: SkillRunStatus;
  startedAt?: number;
  finishedAt?: number;
  summary?: string;
  error?: string;
  unread?: boolean;
}): Promise<SkillRunRecord> {
  const now = Date.now();
  const startedAt = input.startedAt ?? now;
  const historyOn = await isRunHistoryEnabled();
  const version = input.version ?? (await latestVersionNumber(input.skillId).catch(() => 1));

  const rec: SkillRunRecord = {
    id: input.id || `run-${startedAt}-${Math.random().toString(36).slice(2, 7)}`,
    skillId: input.skillId,
    skillSlug: input.skillSlug,
    skillName: input.skillName,
    version,
    scheduleId: input.scheduleId,
    trigger: input.trigger,
    status: input.status ?? 'running',
    startedAt,
    finishedAt: input.finishedAt,
    endedAt: input.finishedAt,
    durationMs: input.finishedAt ? Math.max(0, input.finishedAt - startedAt) : undefined,
    unread: input.unread ?? (input.trigger === 'schedule' && input.status !== 'running'),
    updatedAt: now,
    ...(historyOn
      ? {
        approvalId: input.approvalId,
        conversationId: input.conversationId,
        taskIds: input.taskIds,
        inputs: input.inputs,
        outputPreview: capPreview(input.outputPreview),
        model: input.model,
        summary: input.summary,
        error: input.error,
      }
      : {}),
  };
  await idbPut(STORES.skillRuns, rec).catch(() => { });
  await enforceRetention(rec.skillId, rec.scheduleId, now);
  return rec;
}

export async function updateRun(
  runId: string,
  patch: Partial<Omit<SkillRunRecord, 'id'>>,
): Promise<SkillRunRecord | null> {
  const existing = await idbGet<SkillRunRecord>(STORES.skillRuns, runId).catch(() => null);
  if (!existing) return null;
  const next: SkillRunRecord = { ...existing, ...patch, updatedAt: Date.now() };
  await idbPut(STORES.skillRuns, next).catch(() => { });
  return next;
}

export async function finishRun(
  runId: string,
  patch: {
    status: Exclude<SkillRunStatus, 'running'>;
    summary?: string;
    error?: string;
    outputPreview?: string;
    usage?: SkillRunUsage;
    outputs?: Record<string, unknown>;
    taskIds?: string[];
    approvalId?: string;
    unread?: boolean;
  },
): Promise<SkillRunRecord | null> {
  const existing = await idbGet<SkillRunRecord>(STORES.skillRuns, runId).catch(() => null);
  if (!existing) return null;
  const finishedAt = Date.now();
  const historyOn = await isRunHistoryEnabled();
  const next: SkillRunRecord = {
    ...existing,
    status: patch.status,
    finishedAt,
    endedAt: finishedAt,
    durationMs: Math.max(0, finishedAt - existing.startedAt),
    unread: patch.unread ?? (existing.trigger === 'schedule' ? true : existing.unread),
    updatedAt: finishedAt,
    ...(historyOn
      ? {
        summary: patch.summary ?? existing.summary,
        error: patch.error,
        outputPreview: capPreview(patch.outputPreview) ?? existing.outputPreview,
        usage: patch.usage ?? existing.usage,
        outputs: patch.outputs ?? existing.outputs,
        taskIds: patch.taskIds ?? existing.taskIds,
        approvalId: patch.approvalId ?? existing.approvalId,
      }
      : {
        error: undefined,
        summary: undefined,
        outputPreview: undefined,
        usage: undefined,
        outputs: undefined,
        taskIds: undefined,
        inputs: undefined,
      }),
  };
  await idbPut(STORES.skillRuns, next).catch(() => { });
  return next;
}

export async function markRunRead(runId: string): Promise<void> {
  await updateRun(runId, { unread: false });
}

export async function markAllScheduleRunsRead(): Promise<void> {
  const runs = await listRuns({ trigger: 'schedule' });
  for (const r of runs) {
    if (r.unread) await updateRun(r.id, { unread: false });
  }
}

export async function markScheduledRunWaitingApproval(
  runId: string,
  approvalId: string,
  skillName: string,
  title: string,
): Promise<void> {
  await updateRun(runId, {
    status: 'waiting',
    approvalId,
    summary: `Needs approval: ${title}`.slice(0, 80),
    unread: true,
  });
  const { notifyTaskDone } = await import('../notify');
  notifyTaskDone({
    taskId: runId,
    runId,
    title: `${skillName} needs your approval`,
    body: title,
    ok: true,
  });
}

export async function finalizeRunWithTraceCount(
  runId: string | undefined,
  opts: {
    status: Exclude<SkillRunStatus, 'running'>;
    summary?: string;
    error?: string;
    outputPreview?: string;
    taskId?: string;
    outputs?: Record<string, unknown>;
  },
): Promise<void> {
  if (!runId) return;
  const traces = opts.taskId ? await AgentTraceCollector.getTrace(opts.taskId).catch(() => []) : [];
  const toolCalls = traces.reduce((acc, t) => acc + (Array.isArray(t.toolCalls) ? t.toolCalls.length : 0), 0);
  await finishRun(runId, {
    status: opts.status,
    summary: opts.summary,
    error: opts.error,
    outputPreview: opts.outputPreview,
    outputs: opts.outputs,
    usage: toolCalls > 0 ? { toolCalls } : undefined,
  }).catch(() => { });
}
