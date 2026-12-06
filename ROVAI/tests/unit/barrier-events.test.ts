import { describe, it, expect } from 'vitest';
import { EVENTS } from '../../src/content/barrier';

describe('barrier events', () => {
  it('exports at least 35 events', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(35);
  });

  it('contains the core interaction events', () => {
    for (const ev of ['keydown', 'click', 'mousedown', 'wheel', 'touchstart']) {
      expect(EVENTS, `missing ${ev}`).toContain(ev);
    }
  });

  it('contains pointer + drag events', () => {
    for (const ev of ['pointerdown', 'pointerup', 'dragstart', 'drop']) {
      expect(EVENTS).toContain(ev);
    }
  });

  it('contains composition + input events', () => {
    for (const ev of ['compositionstart', 'input', 'beforeinput']) {
      expect(EVENTS).toContain(ev);
    }
  });

  it('has no duplicate events', () => {
    expect(new Set(EVENTS).size).toBe(EVENTS.length);
  });
});
