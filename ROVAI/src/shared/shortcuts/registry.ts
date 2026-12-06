export interface Shortcut {
  id: string;
  name: string;
  description: string;
  defaultMac: string; // e.g. 'Cmd+L'
  defaultWin: string; // e.g. 'Ctrl+L'
  scope: 'global' | 'sidecar' | 'page';
  action: string; // IPC message type or action id
  enabled: boolean;
}

export const SHORTCUTS: Shortcut[] = [
  {
    id: 'open-sidecar',
    name: 'Open Sidecar',
    description: 'Open the AI side panel',
    defaultMac: 'Cmd+Shift+Y',
    defaultWin: 'Ctrl+Shift+Y',
    scope: 'global',
    action: 'OPEN_SIDECAR',
    enabled: true,
  },
  {
    id: 'ask-quick',
    name: 'Quick Ask',
    description: 'Ask AI about the current page',
    defaultMac: 'Cmd+Shift+U',
    defaultWin: 'Ctrl+Shift+U',
    scope: 'global',
    action: 'QUICK_ASK',
    enabled: true,
  },
  {
    id: 'inline-assistant',
    name: 'Inline Assistant',
    description: 'Open inline assistant with selected text',
    defaultMac: 'Cmd+Shift+K',
    defaultWin: 'Ctrl+Shift+K',
    scope: 'global',
    action: 'INLINE_ASSISTANT',
    enabled: true,
  },
  {
    id: 'toggle-voice',
    name: 'Toggle Voice',
    description: 'Start or stop voice assistant interaction',
    defaultMac: 'Cmd+Shift+L',
    defaultWin: 'Ctrl+Shift+L',
    scope: 'global',
    action: 'TOGGLE_VOICE',
    enabled: true,
  },
  {
    id: 'new-conversation',
    name: 'New Conversation',
    description: 'Start a new chat conversation',
    defaultMac: 'Cmd+N',
    defaultWin: 'Ctrl+N',
    scope: 'sidecar',
    action: 'NEW_CONVERSATION',
    enabled: true,
  },
  {
    id: 'send-message',
    name: 'Send Message',
    description: 'Send the current message in chat',
    defaultMac: 'Enter',
    defaultWin: 'Enter',
    scope: 'sidecar',
    action: 'SEND_MESSAGE',
    enabled: true,
  },
  {
    id: 'focus-input',
    name: 'Focus Input',
    description: 'Focus the message textarea in Sidecar',
    defaultMac: 'Cmd+I',
    defaultWin: 'Ctrl+I',
    scope: 'sidecar',
    action: 'FOCUS_INPUT',
    enabled: true,
  },
  {
    id: 'close-sidecar',
    name: 'Close Sidecar',
    description: 'Dismiss the side panel',
    defaultMac: 'Escape',
    defaultWin: 'Escape',
    scope: 'sidecar',
    action: 'CLOSE_SIDECAR',
    enabled: true,
  },
];

export interface ParsedShortcut {
  modifiers: string[];
  key: string;
}

export function parseShortcut(str: string): ParsedShortcut {
  const parts = str.split('+').map((p) => p.trim());
  const rawKey = parts.pop() || '';
  const key = rawKey.toLowerCase();
  const modifiers = parts;
  return { modifiers, key };
}

export function formatShortcutForPlatform(shortcut: Shortcut, isMac?: boolean): string {
  const mac = isMac !== undefined ? isMac : typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
  return mac ? shortcut.defaultMac : shortcut.defaultWin;
}
