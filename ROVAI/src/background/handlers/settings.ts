import { createScopedLogger } from '../../shared/logger';
import { MSG } from '../../shared/ipc/types';
import { getLLMConfig } from '../llm/config';
import {
  saveSchedule,
  scheduleTask,
  cancelScheduledTask,
  listScheduledTasks,
  setScheduledTaskEnabled,
  updateScheduledTask,
  runScheduledTaskNow,
  type SaveScheduleInput,
} from '../scheduled-tasks';
import {
  getRunDetail,
  listRuns,
  markAllScheduleRunsRead,
  markRunRead,
  type SkillRunTrigger,
} from '../skills/runs';
import { getSkill } from '../../shared/skills/registry';
import { ensureInitialVersion, listVersions, restoreVersion } from '../../shared/skills/versions';

const log = createScopedLogger('handlers/settings');

export async function handle(
  msg: { type: string; payload?: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (msg.type === MSG.SETTINGS_API_KEY_STATUS) {
    log.debug('settings SETTINGS_API_KEY_STATUS');
    // "Is the app usable?" — true once the Chat slot has a provider and model.
    const cfg = await getLLMConfig();
    return { ok: true, data: { configured: cfg.configured, last4: null } };
  }

  log.debug(`settings ${msg.type}`, msg.payload);
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};

  switch (msg.type) {
    case 'SCHEDULE_TASK':
      if (payload.recurrence || payload.skillId || payload.skillSlug) {
        return saveSchedule(payload as unknown as SaveScheduleInput);
      }
      return scheduleTask(
        String(payload.prompt ?? ''),
        (payload.interval as 'hourly' | 'daily' | 'weekly') ?? 'daily',
      );
    case 'LIST_SCHEDULED_TASKS':
      return { ok: true, tasks: await listScheduledTasks() };
    case 'CANCEL_SCHEDULED_TASK':
      return { ok: await cancelScheduledTask(String(payload.id ?? '')) };
    case 'SET_SCHEDULED_TASK_ENABLED':
      return {
        ok: await setScheduledTaskEnabled(String(payload.id ?? ''), payload.enabled !== false),
      };
    case 'UPDATE_SCHEDULED_TASK':
      return updateScheduledTask(
        String(payload.id ?? ''),
        payload as unknown as Partial<SaveScheduleInput>,
      );
    case 'RUN_SCHEDULED_TASK':
      return runScheduledTaskNow(String(payload.id ?? ''));
    case 'RUNS_LIST':
      return {
        ok: true,
        runs: await listRuns({
          skillId: typeof payload.skillId === 'string' ? payload.skillId : undefined,
          scheduleId: typeof payload.scheduleId === 'string' ? payload.scheduleId : undefined,
          trigger: typeof payload.trigger === 'string' ? (payload.trigger as SkillRunTrigger) : undefined,
          since: typeof payload.since === 'number' ? payload.since : undefined,
          limit: typeof payload.limit === 'number' ? payload.limit : 200,
        }),
      };
    case 'RUN_DETAIL':
      return { ok: true, ...(await getRunDetail(String(payload.runId ?? ''))) };
    case 'VERSIONS_LIST': {
      const skillId = String(payload.skillId ?? '');
      let versions = await listVersions(skillId);
      if (versions.length === 0 && skillId) {
        const s = await getSkill(skillId).catch(() => null);
        if (s) versions = await ensureInitialVersion(s);
      }
      return { ok: true, versions };
    }
    case 'VERSION_RESTORE': {
      const skillId = String(payload.skillId ?? '');
      const version = Number(payload.version ?? 0);
      const restored = await restoreVersion(skillId, version);
      return { ok: Boolean(restored), skill: restored };
    }
    case 'RUN_MARK_READ':
      if (payload.all) await markAllScheduleRunsRead();
      else if (typeof payload.runId === 'string') await markRunRead(payload.runId);
      return { ok: true };
    case 'GET_FEATURE_FLAGS':
      return { ok: true, flags: {} };
    default:
      return { ok: true, echoedType: msg.type, payload: msg.payload };
  }
}
