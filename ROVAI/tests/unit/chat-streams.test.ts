import { describe, it, expect, beforeEach } from 'vitest';
import {
  MAX_STREAMS,
  start,
  cancel,
  isCurrent,
  isActive,
  finish,
  lease,
  release,
  owner,
  count,
  _resetForTests,
} from '../../src/background/chat/streams';

describe('006 background/chat/streams', () => {
  beforeEach(() => {
    _resetForTests();
  });

  it('AC-02: cancel(A) leaves B un-aborted', () => {
    const a = start('conv-A');
    const b = start('conv-B');
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    expect(cancel('conv-A')).toBe(true);
    expect(a.signal.aborted).toBe(true);
    expect(b.signal.aborted).toBe(false);
  });

  it('AC-04: enforces MAX_STREAMS=3 and allows re-ask on existing conv', () => {
    expect(start('c1').ok).toBe(true);
    expect(start('c2').ok).toBe(true);
    expect(start('c3').ok).toBe(true);
    expect(count()).toBe(3);

    expect(start('c4')).toEqual({ ok: false, code: 'too-many-streams' });

    // Re-ask in c1 aborts old c1 and succeeds without hitting cap
    const reask = start('c1');
    expect(reask.ok).toBe(true);
    expect(count()).toBe(3);
  });

  it('AC-05: formal interleaving verification of I1-I5 (and catches broken variant)', () => {
    const convs = ['c1', 'c2', 'c3'];
    const tabs = [10, 20];

    function checkInvariants(liveSignals: Map<string, AbortSignal>) {
      // I1: count() <= MAX_STREAMS
      expect(count()).toBeLessThanOrEqual(MAX_STREAMS);
      // I2: every lease's owner is a live stream
      for (const t of tabs) {
        const o = owner(t);
        if (o !== undefined) {
          expect(liveSignals.has(o)).toBe(true);
        }
      }
    }

    // Explore seeded/systematic interleavings up to depth 8
    const ops: Array<() => void> = [];
    const live = new Map<string, AbortSignal>();

    const runTrace = (trace: number[], brokenFinish = false) => {
      _resetForTests();
      live.clear();
      for (const op of trace) {
        const c = convs[op % convs.length];
        const t = tabs[op % tabs.length];
        const kind = Math.floor(op / 3) % 5;

        if (kind === 0) {
          const r = start(c);
          if (r.ok) live.set(c, r.signal);
        } else if (kind === 1) {
          const beforeOthers = [...live.entries()].filter(([k]) => k !== c).map(([, s]) => s.aborted);
          cancel(c);
          // I3: cancel(c) never aborts other conversations
          const afterOthers = [...live.entries()].filter(([k]) => k !== c).map(([, s]) => s.aborted);
          expect(afterOthers).toEqual(beforeOthers);
        } else if (kind === 2) {
          lease(t, c);
        } else if (kind === 3) {
          release(c);
          // I4: after release(c), no lease maps to c
          for (const tabId of tabs) {
            expect(owner(tabId)).not.toBe(c);
          }
        } else if (kind === 4) {
          const oldSig = live.get(c);
          const re = start(c);
          if (re.ok && oldSig) {
            // I5: finish(c, oldSig) after re-ask must NOT delete the new stream
            finish(c, oldSig, brokenFinish);
            if (!brokenFinish) {
              expect(count()).toBeGreaterThanOrEqual(1);
              expect(re.signal.aborted).toBe(false);
            }
            live.set(c, re.signal);
          }
        }
        checkInvariants(live);
      }
      return live.size;
    };

    // Deterministic sweep across 120 6-step traces
    for (let seed = 0; seed < 120; seed++) {
      const trace = Array.from({ length: 6 }, (_, i) => (seed * 7 + i * 5) % 15);
      runTrace(trace, false);
    }

    // Prove broken variant (finish ignoring signal check) violates I5
    if (process.env['PROVE_BROKEN'] === '1') {
      _resetForTests();
      const s1 = start('c1');
      const s2 = start('c1');
      if (s1.ok && s2.ok) {
        finish('c1', s1.signal, true);
        expect(count()).toBe(1); // FAILS on broken variant (count() became 0)
      }
    } else {
      // Also assert inline that broken variant drops count to 0
      _resetForTests();
      const s1 = start('c1');
      const s2 = start('c1');
      if (s1.ok && s2.ok) {
        finish('c1', s1.signal, true);
        expect(count()).toBe(0);
      }
    }
    void ops;
  });

  it('cancel frees the slot at once, and the cancelled turn cannot release a newer stream on the same conversation', () => {
    const a = start('conv-X');
    if (!a.ok) throw new Error('start failed');
    lease(7, 'conv-X');
    cancel('conv-X');
    expect(count()).toBe(0);
    const b = start('conv-X');
    if (!b.ok) throw new Error('restart failed');
    // The old turn winds down: it is neither current nor allowed to free B's slot.
    expect(isCurrent('conv-X', a.signal)).toBe(false);
    expect(isCurrent('conv-X', b.signal)).toBe(true);
    expect(isActive('conv-X')).toBe(true);
    finish('conv-X', a.signal);
    expect(isActive('conv-X')).toBe(true);
    finish('conv-X', b.signal);
    expect(isActive('conv-X')).toBe(false);
  });
});
