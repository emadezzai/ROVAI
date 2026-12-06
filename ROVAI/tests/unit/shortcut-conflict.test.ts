import { describe, it, expect, vi, beforeEach } from 'vitest';
import { detectConflict } from '../../src/shared/shortcuts/conflicts';

describe('17.T3 — File test: Shortcut Conflict Detection', () => {
  beforeEach(() => {
    // Mock chrome.commands.getAll
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).chrome = {
      commands: {
        getAll: vi.fn((callback) => {
          callback([
            { name: 'open-sidecar', shortcut: 'Ctrl+L' },
            { name: 'ask-quick', shortcut: 'Ctrl+K' },
            { name: 'toggle-voice', shortcut: 'Ctrl+Shift+V' },
          ]);
        }),
      },
    };
  });

  it('detects duplicate shortcut as conflict', async () => {
    const hasConflict = await detectConflict('Ctrl+L', 'global', 'new-command');
    expect(hasConflict).toBe(true);
  });

  it('ignores self-command when checking conflict', async () => {
    const hasConflict = await detectConflict('Ctrl+L', 'global', 'open-sidecar');
    expect(hasConflict).toBe(false);
  });

  it('allows unique shortcut without conflict', async () => {
    const hasConflict = await detectConflict('Ctrl+Shift+U', 'global', 'new-command');
    expect(hasConflict).toBe(false);
  });
});
