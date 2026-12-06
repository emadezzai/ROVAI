import { describe, it, expect } from 'vitest';
import { SHORTCUTS } from '../../src/shared/shortcuts/registry';

describe('17.T7 — LLM test: Shortcuts Discoverability in UI', () => {
  it('defines intuitive and discoverable default shortcuts', () => {
    // Assert all primary commands have documented names, descriptions, and defaults
    for (const shortcut of SHORTCUTS) {
      expect(shortcut.id).toBeTruthy();
      expect(shortcut.name).toBeTruthy();
      expect(shortcut.description).toBeTruthy();
      expect(shortcut.defaultMac).toBeTruthy();
      expect(shortcut.defaultWin).toBeTruthy();
    }

    // Chrome reserves Cmd/Ctrl+L (address bar), +K (search) and +J (downloads),
    // so extension commands MUST avoid them or they silently never fire. The
    // primary commands use the Cmd/Ctrl+Shift+<letter> space instead.
    const RESERVED = ['Cmd+L', 'Ctrl+L', 'Cmd+K', 'Ctrl+K', 'Cmd+J', 'Ctrl+J'];
    for (const s of SHORTCUTS.filter((x) => x.scope === 'global')) {
      expect(RESERVED, s.id).not.toContain(s.defaultMac);
      expect(RESERVED, s.id).not.toContain(s.defaultWin);
      expect(s.defaultMac, s.id).toMatch(/^Cmd\+Shift\+/);
      expect(s.defaultWin, s.id).toMatch(/^Ctrl\+Shift\+/);
    }

    const openSidecar = SHORTCUTS.find((s) => s.id === 'open-sidecar');
    expect(openSidecar?.defaultMac).toBe('Cmd+Shift+Y');

    const quickAsk = SHORTCUTS.find((s) => s.id === 'ask-quick');
    expect(quickAsk?.defaultMac).toBe('Cmd+Shift+U');
  });
});
