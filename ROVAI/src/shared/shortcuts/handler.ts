import { parseShortcut } from './registry';

export function isMatchingShortcut(e: KeyboardEvent, ...shortcuts: string[]): boolean {
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform);

  return shortcuts.some((s) => {
    if (!s) return false;
    const { modifiers, key } = parseShortcut(s);

    // Normalize keys
    const eventKey = e.key.toLowerCase();
    if (eventKey !== key) {
      return false;
    }

    // Evaluate modifiers
    const hasCmd = modifiers.includes('Cmd') || modifiers.includes('Command');
    const hasCtrl = modifiers.includes('Ctrl') || modifiers.includes('Control');
    const hasShift = modifiers.includes('Shift');
    const hasAlt = modifiers.includes('Alt') || modifiers.includes('Option');

    const expectedCmdOrCtrl = hasCmd
      ? isMac
        ? e.metaKey
        : e.ctrlKey
      : hasCtrl
      ? e.ctrlKey
      : false;

    if (hasCmd || hasCtrl) {
      if (!expectedCmdOrCtrl) return false;
    } else {
      if (e.metaKey || (e.ctrlKey && !isMac)) return false;
    }

    if (hasShift !== e.shiftKey) return false;
    if (hasAlt !== e.altKey) return false;

    return true;
  });
}

export function dispatchSidecarShortcut(
  e: KeyboardEvent,
  handlers: Record<string, () => void>,
): boolean {
  for (const [shortcutStr, action] of Object.entries(handlers)) {
    if (isMatchingShortcut(e, shortcutStr)) {
      e.preventDefault();
      action();
      return true;
    }
  }
  return false;
}
