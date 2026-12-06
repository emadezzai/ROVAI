import { describe, it, expect } from 'vitest';
import { migrateV1, type ScheduledTask } from '../../src/background/scheduled-tasks';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

describe('018 T-01 (V5 formal) — 500-form seeded v1->v2 schedule migration & idempotency', () => {
  it('migrates 500 generated v1 stores idempotently (migrate x1 == migrate x3) preserving prompts and legacy interval', () => {
    const rand = mulberry32(20260418);
    const intervals: Array<'hourly' | 'daily' | 'weekly'> = ['hourly', 'daily', 'weekly'];
    const tzs = ['Africa/Cairo', 'Europe/Berlin', 'America/New_York', 'UTC'];

    for (let i = 0; i < 500; i++) {
      const count = 1 + Math.floor(rand() * 4);
      const store: ScheduledTask[] = [];
      for (let j = 0; j < count; j++) {
        store.push({
          id: `v1-${i}-${j}`,
          prompt: `Prompt payload #${i}-${j} (${Math.floor(rand() * 1e6)})`,
          interval: intervals[Math.floor(rand() * intervals.length)],
          enabled: rand() > 0.25,
          createdAt: 1_700_000_000_000 + Math.floor(rand() * 100_000_000),
          ...(rand() > 0.5 ? { lastRunAt: 1_700_100_000_000 + Math.floor(rand() * 10_000_000) } : {}),
        });
      }

      const tz = tzs[i % tzs.length];
      const pass1 = migrateV1(store, tz);
      const pass2 = migrateV1(pass1, tz);
      const pass3 = migrateV1(pass2, tz);

      expect(pass1).toHaveLength(store.length);
      expect(pass2).toEqual(pass1);
      expect(pass3).toEqual(pass1);

      for (let j = 0; j < store.length; j++) {
        expect(pass1[j].v).toBe(2);
        expect(pass1[j].prompt).toBe(store[j].prompt);
        expect(pass1[j].interval).toBe(store[j].interval);
        expect(pass1[j].enabled).toBe(store[j].enabled);
        expect(pass1[j].tz).toBe(tz);
        if (store[j].interval === 'hourly') {
          expect(pass1[j].recurrence).toEqual({ kind: 'interval', minutes: 60 });
        } else if (store[j].interval === 'weekly') {
          expect(pass1[j].recurrence.kind).toBe('weekly');
        } else {
          expect(pass1[j].recurrence.kind).toBe('daily');
        }
      }
    }
  });
});
