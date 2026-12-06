import { register } from './registry';
import type { ToolContext } from './context';
import {
  saveSchedule,
  scheduleTask,
  cancelScheduledTask,
  listScheduledTasks,
} from '../scheduled-tasks';
import { getSkill } from '../../shared/skills/registry';
import { localTimeZone, type RecurrenceSpec } from '../../shared/schedules/recurrence';

const DAY_NAMES: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export const SCHEDULE_TASK_SCHEMA = {
  description:
    'Schedule a recurring agent prompt or saved skill ("every weekday at 08:30 run brief", ' +
    '"every day check X"). Also lists or cancels existing schedules.',
  input_schema: {
    type: 'object' as const,
    properties: {
      action: { type: 'string', enum: ['create', 'list', 'cancel'], default: 'create' },
      prompt: { type: 'string', description: 'What the agent should do each run (optional when skillSlug is set)' },
      skillSlug: { type: 'string', description: 'Optional slug of an existing skill to run on schedule' },
      interval: { type: 'string', enum: ['hourly', 'daily', 'weekly'], description: 'Legacy interval preset' },
      at: { type: 'string', description: 'Wall-clock HH:MM (24h) for daily/weekdays/weekly schedules' },
      days: {
        oneOf: [
          { type: 'string', enum: ['weekdays', 'daily'] },
          { type: 'array', items: { type: 'string' } },
        ],
        description: 'Days of week (weekdays, daily, or day names like ["mon","thu"])',
      },
      inputs: { type: 'object', description: 'Input variables keyed by argument name when scheduling a skill' },
      id: { type: 'string', description: 'Scheduled task id (for cancel)' },
    },
    required: ['action'],
  },
};

function parseRecurrenceArgs(args: {
  interval?: 'hourly' | 'daily' | 'weekly';
  at?: string;
  days?: string | Array<string | number>;
}): RecurrenceSpec | undefined {
  const at = typeof args.at === 'string' && /^\d{1,2}:\d{2}$/.test(args.at.trim()) ? args.at.trim() : undefined;
  if (args.days === 'weekdays') {
    return { kind: 'weekdays', at: at ?? '09:00' };
  }
  if (args.days === 'daily') {
    return { kind: 'daily', at: at ?? '09:00' };
  }
  if (Array.isArray(args.days) && args.days.length > 0) {
    const nums = args.days
      .map((d) => (typeof d === 'number' ? d : DAY_NAMES[String(d).toLowerCase().trim()]))
      .filter((n): n is number => typeof n === 'number' && n >= 0 && n <= 6);
    if (nums.length > 0) {
      return { kind: 'weekly', days: [...new Set(nums)], at: at ?? '09:00' };
    }
  }
  if (at) {
    return { kind: 'daily', at };
  }
  if (args.interval === 'hourly') return { kind: 'interval', minutes: 60 };
  if (args.interval === 'weekly') return { kind: 'weekly', days: [1], at: '09:00' };
  if (args.interval === 'daily') return { kind: 'daily', at: '09:00' };
  return undefined;
}

export async function scheduleTaskHandler(
  args: {
    action?: string;
    id?: string;
    prompt?: string;
    skillSlug?: string;
    interval?: 'hourly' | 'daily' | 'weekly';
    at?: string;
    days?: string | Array<string | number>;
    inputs?: Record<string, string>;
  },
  ctx: ToolContext,
): Promise<unknown> {
  const action = String(args?.action || 'create');
  await ctx.updateStatus('Working');

  switch (action) {
    case 'create': {
      const slug = typeof args?.skillSlug === 'string' ? args.skillSlug.trim() : '';
      const rec = parseRecurrenceArgs(args || {});
      if (slug || args?.at || args?.days) {
        let skillId: string | undefined;
        let resolvedPrompt = String(args?.prompt ?? '').trim();
        if (slug) {
          const skill = await getSkill(slug).catch(() => null);
          if (!skill) return { error: `Skill not found: /${slug}` };
          skillId = skill.id;
          if (!resolvedPrompt) resolvedPrompt = `Run /${skill.slug}`;
        }
        return saveSchedule({
          skillId,
          skillSlug: slug || undefined,
          prompt: resolvedPrompt,
          inputs: args?.inputs,
          recurrence: rec ?? { kind: 'daily', at: '09:00' },
          tz: localTimeZone(),
        });
      }
      return scheduleTask(String(args?.prompt ?? ''), args?.interval ?? 'daily');
    }
    case 'list':
      return { ok: true, tasks: await listScheduledTasks() };
    case 'cancel':
      return { ok: await cancelScheduledTask(String(args?.id ?? '')) };
    default:
      return { ok: false, error: `unknown action: ${action}` };
  }
}

register('schedule_task', SCHEDULE_TASK_SCHEMA, scheduleTaskHandler);
