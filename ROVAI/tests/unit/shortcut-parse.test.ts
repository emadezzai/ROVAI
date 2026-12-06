import { describe, it, expect } from 'vitest';
import { parseShortcut } from '../../src/shared/shortcuts/registry';

describe('17.T1 — File test: Shortcut Parsing', () => {
  it('parses single-modifier shortcuts accurately', () => {
    const result = parseShortcut('Cmd+L');
    expect(result.modifiers).toEqual(['Cmd']);
    expect(result.key).toBe('l');
  });

  it('parses multi-modifier shortcuts accurately', () => {
    const result = parseShortcut('Cmd+Shift+V');
    expect(result.modifiers).toEqual(['Cmd', 'Shift']);
    expect(result.key).toBe('v');
  });

  it('parses complex control-alt combinations', () => {
    const result = parseShortcut('Ctrl+Alt+Delete');
    expect(result.modifiers).toEqual(['Ctrl', 'Alt']);
    expect(result.key).toBe('delete');
  });

  it('handles shortcuts without modifiers', () => {
    const result = parseShortcut('Escape');
    expect(result.modifiers).toEqual([]);
    expect(result.key).toBe('escape');
  });
});
