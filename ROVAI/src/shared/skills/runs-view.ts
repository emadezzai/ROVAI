import {
  idbGet,
  idbGetAll,
  idbGetAllByIndex,
  STORES,
} from '../storage/idb';

export type SkillRunTrigger =
  | 'slash'
  | 'agent'
  | 'schedule'
  | 'menu'
  | 'omnibox'
  | 'inline'
  | 'ntp'
  | 'shortcut'
  | 'surface'
  | 'chain';

export type SkillRunStatus = 'running' | 'waiting' | 'done' | 'error' | 'stopped' | 'missed';

export interface SkillRunUsage {
  inputTokens?: number;
  outputTokens?: number;
  inTokens?: number;
  outTokens?: number;
  toolCalls?: number;
}

export interface SkillRunRecord {
  id: string;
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
  status: SkillRunStatus;
  startedAt: number;
  finishedAt?: number;
  endedAt?: number;
  durationMs?: number;
  summary?: string;
  error?: string;
  usage?: SkillRunUsage;
  outputs?: Record<string, unknown>;
  unread?: boolean;
  updatedAt?: number;
}

export interface RunDailyBucket {
  date: string;
  count: number;
  failed: number;
}

export interface SkillRunStats {
  count: number;
  succeeded: number;
  failed: number;
  stopped: number;
  /** Ratio 0..1 computed strictly as succeeded / (succeeded + failed); 0 when denominator is 0. */
  successRate: number;
  medianMs: number;
  daily: RunDailyBucket[];
}

export async function getRun(runId: string): Promise<SkillRunRecord | null> {
  return idbGet<SkillRunRecord>(STORES.skillRuns, runId).catch(() => null);
}

export async function listRuns(opts: {
  skillId?: string;
  scheduleId?: string;
  trigger?: SkillRunTrigger;
  since?: number;
  limit?: number;
} = {}): Promise<SkillRunRecord[]> {
  let rows: SkillRunRecord[];
  if (opts.scheduleId) {
    rows = await idbGetAllByIndex<SkillRunRecord>(STORES.skillRuns, 'scheduleId', opts.scheduleId).catch(() => []);
  } else if (opts.skillId) {
    rows = await idbGetAllByIndex<SkillRunRecord>(STORES.skillRuns, 'skillId', opts.skillId).catch(() => []);
  } else {
    rows = await idbGetAll<SkillRunRecord>(STORES.skillRuns).catch(() => []);
  }
  const filtered = rows.filter((r) => {
    if (opts.trigger && r.trigger !== opts.trigger) return false;
    if (opts.since && r.startedAt < opts.since) return false;
    return true;
  });
  const sorted = filtered.sort((a, b) => b.startedAt - a.startedAt);
  return opts.limit && opts.limit > 0 ? sorted.slice(0, opts.limit) : sorted;
}

export async function getRunDetail(runId: string): Promise<{
  run: SkillRunRecord | null;
  traces: unknown[];
}> {
  const run = await getRun(runId);
  if (!run) return { run: null, traces: [] };
  const traces: unknown[] = [];
  for (const tid of run.taskIds ?? []) {
    const key = `traces:${tid}`;
    let foundLocal: unknown[] = [];
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(key).catch(() => ({} as Record<string, unknown>));
      if (Array.isArray(data?.[key])) foundLocal = data[key] as unknown[];
    }
    if (foundLocal.length > 0) {
      traces.push(...foundLocal);
    } else {
      const fromIdb = await idbGetAllByIndex<unknown>(STORES.traces, 'taskId', tid).catch(() => []);
      traces.push(...fromIdb);
    }
  }
  return { run, traces };
}

export function runStats(runs: SkillRunRecord[], nowMs = Date.now()): SkillRunStats {
  const succeeded = runs.filter((r) => r.status === 'done').length;
  const failed = runs.filter((r) => r.status === 'error').length;
  const stopped = runs.filter((r) => r.status === 'stopped' || r.status === 'missed').length;
  const denom = succeeded + failed;
  const successRate = denom > 0 ? succeeded / denom : 0;

  const durations = runs
    .map((r) => r.durationMs)
    .filter((d): d is number => typeof d === 'number' && d >= 0)
    .sort((a, b) => a - b);
  let medianMs = 0;
  if (durations.length > 0) {
    const mid = Math.floor(durations.length / 2);
    medianMs =
      durations.length % 2 === 1 ? durations[mid] : Math.round((durations[mid - 1] + durations[mid]) / 2);
  }

  const dailyMap = new Map<string, RunDailyBucket>();
  for (let d = 29; d >= 0; d--) {
    const dayStr = new Date(nowMs - d * 86_400_000).toISOString().slice(0, 10);
    dailyMap.set(dayStr, { date: dayStr, count: 0, failed: 0 });
  }
  for (const r of runs) {
    const key = new Date(r.startedAt).toISOString().slice(0, 10);
    const b = dailyMap.get(key);
    if (b) {
      b.count += 1;
      if (r.status === 'error') b.failed += 1;
    }
  }

  return {
    count: runs.length,
    succeeded,
    failed,
    stopped,
    successRate,
    medianMs,
    daily: [...dailyMap.values()],
  };
}
