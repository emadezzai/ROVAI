import { describe, it, expect, beforeEach } from 'vitest';
import { isMatchingShortcut } from '../../src/shared/shortcuts/handler';

describe('17.T2 — File test: Shortcut Matching', () => {
  beforeEach(() => {
    // Simulate Mac platform for test consistency
    Object.defineProperty(navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
  });

  it('matches Cmd+L on Mac platform', () => {
    const event = new KeyboardEvent('keydown', {
      key: 'l',
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
    });

    expect(isMatchingShortcut(event, 'Cmd+L')).toBe(true);
    expect(isMatchingShortcut(event, 'Cmd+K')).toBe(false);
  });

  it('matches multiple candidate shortcuts', () => {
    const event = new KeyboardEvent('keydown', {
      key: 'i',
      metaKey: true,
    });

    expect(isMatchingShortcut(event, 'Cmd+N', 'Cmd+I', 'Enter')).toBe(true);
  });

  it('respects shift and alt modifiers', () => {
    const shiftEvent = new KeyboardEvent('keydown', {
      key: 'v',
      metaKey: true,
      shiftKey: true,
    });

    expect(isMatchingShortcut(shiftEvent, 'Cmd+Shift+V')).toBe(true);
    expect(isMatchingShortcut(shiftEvent, 'Cmd+V')).toBe(false);
  });

  it('matches non-modifier keys like Enter or Escape', () => {
    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
    });

    expect(isMatchingShortcut(enterEvent, 'Enter')).toBe(true);
    expect(isMatchingShortcut(enterEvent, 'Escape')).toBe(false);
  });
});
