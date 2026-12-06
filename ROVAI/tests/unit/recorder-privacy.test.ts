// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { installPageRecorder } from '../../src/content/recorder';
import { isSensitiveElement } from '../../src/content/selector';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('015 AC-03 V5 Property — recorder never leaks sensitive field values across 500 seeded forms', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    document.body.innerHTML = '';
  });

  it('drops password, hidden, and cc-* autocomplete inputs across 500 random forms (broken variant fails)', () => {
    const brokenMode = process.env['RECORDER_PRIVACY_BROKEN'] === '1';
    const rng = mulberry32(2026015);
    const leaked: Array<{ seedIdx: number; payload: unknown }> = [];
    const emitted: Array<{ seedIdx: number; type: string; value?: string }> = [];

    (globalThis as Record<string, unknown>).chrome = {
      runtime: {
        sendMessage: async (msg: { type: string; payload?: { type?: string; value?: string } }) => {
          if (msg.type === 'RECORDER_EVENT' && msg.payload) {
            emitted.push({
              seedIdx: emitted.length,
              type: String(msg.payload.type || ''),
              value: msg.payload.value,
            });
          }
        },
      },
    };

    const sensitiveTypes = ['password', 'hidden'];
    const ccAutos = ['cc-number', 'cc-csc', 'cc-exp', 'cc-name'];

    cleanup = installPageRecorder();

    for (let i = 0; i < 500; i++) {
      const form = document.createElement('form');
      const secret = `SECRET_${i}_${Math.floor(rng() * 100000)}`;
      const safeVal = `PublicName_${i}`;

      const fieldSpecs: Array<{ secret: boolean; el: HTMLInputElement }> = [];
      const count = 2 + Math.floor(rng() * 3);
      const secretPos = Math.floor(rng() * count);

      for (let j = 0; j < count; j++) {
        const inp = document.createElement('input');
        inp.id = `f-${i}-${j}`;
        if (j === secretPos) {
          const kind = Math.floor(rng() * 3);
          if (kind === 0) inp.type = sensitiveTypes[0];
          else if (kind === 1) inp.type = sensitiveTypes[1];
          else {
            inp.type = 'text';
            inp.setAttribute('autocomplete', ccAutos[Math.floor(rng() * ccAutos.length)]);
          }
          inp.value = secret;
          fieldSpecs.push({ secret: true, el: inp });
        } else {
          inp.type = 'text';
          inp.value = safeVal;
          fieldSpecs.push({ secret: false, el: inp });
        }
        form.appendChild(inp);
      }

      document.body.innerHTML = '';
      document.body.appendChild(form);

      for (const spec of fieldSpecs) {
        if (brokenMode && spec.secret) {
          // Simulate broken variant where sensitive check is bypassed
          emitted.push({ seedIdx: i, type: 'change', value: spec.el.value });
        } else {
          spec.el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }

      for (const ev of emitted) {
        if (typeof ev.value === 'string' && ev.value.includes(`SECRET_${i}_`)) {
          leaked.push({ seedIdx: i, payload: ev });
        }
      }
      expect(isSensitiveElement(fieldSpecs.find((s) => s.secret)!.el)).toBe(true);
    }

    expect(leaked).toEqual([]);
    expect(emitted.length).toBeGreaterThanOrEqual(500);
  });
});
