export async function detectConflict(
  shortcut: string,
  scope: 'global' | 'page' = 'global',
  currentCommandName?: string,
): Promise<boolean> {
  if (scope === 'global') {
    if (typeof chrome === 'undefined' || !chrome.commands?.getAll) {
      return false;
    }
    return await new Promise<boolean>((resolve) => {
      chrome.commands.getAll((commands) => {
        if (!commands) return resolve(false);
        const normalized = shortcut.trim().toLowerCase();
        const conflict = commands.some((c) => {
          if (currentCommandName && c.name === currentCommandName) {
            return false;
          }
          const existing = c.shortcut?.trim().toLowerCase();
          return existing && existing === normalized;
        });
        resolve(conflict);
      });
    });
  }
  return false;
}
