export type RecurrenceSpec =
  | { kind: 'interval'; minutes: number }
  | { kind: 'daily'; at: string }
  | { kind: 'weekdays'; at: string }
  | { kind: 'weekly'; days: number[]; at: string };

export const MIN_INTERVAL_MINUTES = 15;

export function recurrenceFromLegacy(interval: 'hourly' | 'daily' | 'weekly'): RecurrenceSpec {
  if (interval === 'hourly') return { kind: 'interval', minutes: 60 };
  if (interval === 'weekly') return { kind: 'weekly', days: [1], at: '09:00' };
  return { kind: 'daily', at: '09:00' };
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function parseTimeHHMM(at: string): { hour: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(at || '').trim());
  if (!m) return { hour: 9, minute: 0 };
  const hour = Math.max(0, Math.min(23, Number(m[1])));
  const minute = Math.max(0, Math.min(59, Number(m[2])));
  return { hour, minute };
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let fmt = fmtCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    });
    fmtCache.set(tz, fmt);
  }
  return fmt;
}

export function getZonedParts(utcMs: number, tz: string): ZonedParts {
  const parts = formatterFor(tz).formatToParts(new Date(utcMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) === 24 ? 0 : Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAY_MAP[map.weekday] ?? new Date(utcMs).getUTCDay(),
  };
}

/** Resolves a local calendar date + HH:MM in `tz` to UTC ms (handles DST spring-forward gaps & fall-back folds). */
export function zonedWallToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  tz: string,
): number {
  const targetUtcApprox = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  // First guess: subtract offset at approx time
  const offsetAt = (probeMs: number): number => {
    const p = getZonedParts(probeMs, tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0) - probeMs;
  };
  let guess = targetUtcApprox - offsetAt(targetUtcApprox);
  for (let i = 0; i < 3; i++) {
    const off = offsetAt(guess);
    const refined = targetUtcApprox - off;
    if (refined === guess) break;
    guess = refined;
  }
  // Check for spring-forward gap (where desired wall time doesn't exist in `tz`)
  const check = getZonedParts(guess, tz);
  if (check.hour !== hour || check.minute !== minute || check.day !== day) {
    // Advance until local clock enters the first instant at or after requested wall time
    const desiredOrdinal = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    const checkOrdinal = Date.UTC(check.year, check.month - 1, check.day, check.hour, check.minute, 0, 0);
    if (checkOrdinal > desiredOrdinal) {
      return guess;
    }
    // Try shifted offset an hour ahead
    const ahead = targetUtcApprox - offsetAt(guess + 3_600_000);
    const aheadParts = getZonedParts(ahead, tz);
    if (aheadParts.hour === hour && aheadParts.minute === minute && aheadParts.day === day) {
      return ahead;
    }
    return guess + 3_600_000;
  }
  return guess;
}

export function nextRunAt(rec: RecurrenceSpec, tz: string, fromMs: number): number {
  if (rec.kind === 'interval') {
    const mins = Math.max(MIN_INTERVAL_MINUTES, Math.round(rec.minutes || MIN_INTERVAL_MINUTES));
    return fromMs + mins * 60_000;
  }

  const { hour, minute } = parseTimeHHMM(rec.at);
  const base = getZonedParts(fromMs, tz);

  for (let dayOffset = 0; dayOffset <= 400; dayOffset++) {
    const cal = new Date(Date.UTC(base.year, base.month - 1, base.day + dayOffset));
    const y = cal.getUTCFullYear();
    const m = cal.getUTCMonth() + 1;
    const d = cal.getUTCDate();
    const candMs = zonedWallToUtc(y, m, d, hour, minute, tz);
    if (candMs <= fromMs) continue;

    const candWeekday = getZonedParts(candMs, tz).weekday;
    if (rec.kind === 'weekdays' && (candWeekday === 0 || candWeekday === 6)) continue;
    if (rec.kind === 'weekly') {
      const allowed = rec.days.length > 0 ? rec.days : [1];
      if (!allowed.includes(candWeekday)) continue;
    }
    return candMs;
  }

  return fromMs + 86_400_000;
}

export function nextRuns(rec: RecurrenceSpec, tz: string, fromMs: number, count = 3): number[] {
  const out: number[] = [];
  let cursor = fromMs;
  for (let i = 0; i < count; i++) {
    const n = nextRunAt(rec, tz, cursor);
    out.push(n);
    cursor = n;
  }
  return out;
}

export function dueSince(
  rec: RecurrenceSpec,
  tz: string,
  lastRunAt: number,
  nowMs: number,
  cap = 500,
): number[] {
  if (lastRunAt >= nowMs) return [];
  const out: number[] = [];
  let cursor = lastRunAt;
  while (out.length < cap) {
    const n = nextRunAt(rec, tz, cursor);
    if (n > nowMs || n <= cursor) break;
    out.push(n);
    cursor = n;
  }
  return out;
}

export function formatRecurrence(rec: RecurrenceSpec, tz: string): string {
  if (rec.kind === 'interval') return `Every ${rec.minutes} min`;
  if (rec.kind === 'daily') return `Daily at ${rec.at} (${tz})`;
  if (rec.kind === 'weekdays') return `Weekdays at ${rec.at} (${tz})`;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayList = (rec.days.length ? rec.days : [1]).map((d) => names[d] ?? String(d)).join(', ');
  return `${dayList} at ${rec.at} (${tz})`;
}
