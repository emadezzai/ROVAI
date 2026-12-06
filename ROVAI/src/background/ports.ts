// Port manager for long-lived runtime connections.
// Names: 'sidecar' | 'overlay' | 'inline' | 'voice' | 'agent-task-<id>'

import { registerPort, unregisterPort, broadcast, state } from './state';
import { MSG } from '../shared/ipc/types';
import { classifySender } from '../shared/ipc/trust';

export type Port = chrome.runtime.Port;

export function attachPortListeners(): void {
  chrome.runtime.onConnect.addListener((port) => {
    const extId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    if (classifySender(port.sender, extId) !== 'extension') {
      try {
        port.disconnect();
      } catch {
        /* already closed */
      }
      return;
    }
    registerPort(port.name, port);

    port.onDisconnect.addListener(() => {
      unregisterPort(port.name, port);
    });

    port.onMessage.addListener((msg) => {
      if (!msg) return;

      if (msg.type === 'PORT_PING') {
        try {
          port.postMessage({ type: 'PORT_PONG' });
        } catch {
          /* port closed */
        }
        return;
      }

      if (port.name === 'sidecar') {
        if (msg.type === MSG.SIDECAR_READY) {
          try {
            port.postMessage({
              type: MSG.SIDECAR_READY,
              payload: { conversationId: `conv-${Date.now()}` },
            });
          } catch {
            /* port closed */
          }
        }
      }

      if (port.name === 'overlay') {
        if (msg.type === MSG.BROWSER_TASK_PAUSE_RESUME || msg.type === 'BROWSER_TASK_PAUSE_RESUME') {
          const senderTabId = port.sender?.tab?.id;
          const targets =
            senderTabId != null
              ? ([state.activeOverlays.get(senderTabId)].filter(Boolean) as Array<NonNullable<ReturnType<typeof state.activeOverlays.get>>>)
              : Array.from(state.activeOverlays.values());
          for (const overlay of targets) {
            overlay.isPaused = !overlay.isPaused;
            broadcast('overlay', {
              type: MSG.OVERLAY_TASK_STOP,
              tabId: senderTabId,
              payload: { is_paused: overlay.isPaused, taskId: state.currentTaskId },
            });
          }
        }
      }
    });
  });
}

export function getConnectedPorts(name: string): Port[] {
  return Array.from(state.ports.get(name) ?? []);
}

export { broadcast };
