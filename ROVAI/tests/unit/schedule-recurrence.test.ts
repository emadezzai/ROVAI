import { describe, it, expect } from 'vitest';
import {
  dueSince,
  getZonedParts,
  nextRunAt,
  nextRuns,
} from '../../src/shared/schedules/recurrence';

describe('018 T-01 — DST-safe calendar recurrence (nextRunAt, nextRuns, dueSince)', () => {
  it('computes 3 weekday runs skipping Saturday and Sunday', () => {
    const startMs = Date.UTC(2026, 2, 6, 8, 0, 0);
    const runs = nextRuns({ kind: 'weekdays', at: '08:30' }, 'Africa/Cairo', startMs, 3);
    expect(runs).toHaveLength(3);
    const parts = runs.map((ms) => getZonedParts(ms, 'Africa/Cairo'));
    expect(parts.map((p) => `${p.month}-${p.day} ${p.hour}:${p.minute} w${p.weekday}`)).toEqual([
      '3-9 8:30 w1',
      '3-10 8:30 w2',
      '3-11 8:30 w3',
    ]);
  });

  it('handles DST transitions across Europe/Berlin, America/New_York, and Africa/Cairo', () => {
    const cases: Array<{ tz: string; fromIso: string; at: string; expectedWallHour: number }> = [
      { tz: 'Europe/Berlin', fromIso: '2026-03-28T10:00:00Z', at: '08:30', expectedWallHour: 8 },
      { tz: 'America/New_York', fromIso: '2026-10-31T15:00:00Z', at: '09:15', expectedWallHour: 9 },
      { tz: 'Africa/Cairo', fromIso: '2026-04-23T12:00:00Z', at: '08:30', expectedWallHour: 8 },
    ];

    for (const c of cases) {
      const fromMs = Date.parse(c.fromIso);
      const next = nextRunAt({ kind: 'daily', at: c.at }, c.tz, fromMs);
      expect(next).toBeGreaterThan(fromMs);
      const p = getZonedParts(next, c.tz);
      expect(p.hour).toBe(c.expectedWallHour);
    }
  });

  it('computes all missed occurrences across a weekend via dueSince()', () => {
    const last = Date.UTC(2026, 9, 1, 12, 0, 0);
    const now = Date.UTC(2026, 9, 5, 12, 0, 0);
    const due = dueSince({ kind: 'daily', at: '09:00' }, 'UTC', last, now);
    expect(due).toHaveLength(4);
    expect(due[0]).toBe(Date.UTC(2026, 9, 2, 9, 0, 0));
    expect(due[3]).toBe(Date.UTC(2026, 9, 5, 9, 0, 0));
  });
});
