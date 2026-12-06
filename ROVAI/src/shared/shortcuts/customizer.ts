import { SHORTCUTS, Shortcut } from './registry';

const SHORTCUT_OVERRIDES_KEY = 'shortcutOverrides';

export type ShortcutOverrides = Record<string, string>;

export async function getCustomShortcuts(): Promise<Shortcut[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return SHORTCUTS;
  }

  try {
    const res = await chrome.storage.sync.get(SHORTCUT_OVERRIDES_KEY);
    const overrides: ShortcutOverrides = (res?.[SHORTCUT_OVERRIDES_KEY] as ShortcutOverrides) || {};

    return SHORTCUTS.map((s) => {
      if (overrides[s.id]) {
        return {
          ...s,
          defaultMac: overrides[s.id] || s.defaultMac,
          defaultWin: overrides[s.id] || s.defaultWin,
        };
      }
      return s;
    });
  } catch {
    return SHORTCUTS;
  }
}

export async function setCustomShortcut(id: string, shortcutStr: string): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return;
  }

  const res = await chrome.storage.sync.get(SHORTCUT_OVERRIDES_KEY);
  const overrides: ShortcutOverrides = (res?.[SHORTCUT_OVERRIDES_KEY] as ShortcutOverrides) || {};
  overrides[id] = shortcutStr;
  await chrome.storage.sync.set({ [SHORTCUT_OVERRIDES_KEY]: overrides });
}

export async function resetShortcut(id: string): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.sync) {
    return;
  }

  const res = await chrome.storage.sync.get(SHORTCUT_OVERRIDES_KEY);
  const overrides: ShortcutOverrides = (res?.[SHORTCUT_OVERRIDES_KEY] as ShortcutOverrides) || {};
  delete overrides[id];
  await chrome.storage.sync.set({ [SHORTCUT_OVERRIDES_KEY]: overrides });
}
