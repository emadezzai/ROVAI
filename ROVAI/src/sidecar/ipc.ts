// IPC helpers for the Sidecar React UI

import { MSG, type MessageType, categoryOf } from '../shared/ipc/types';

export { MSG, categoryOf, type MessageType };

export interface IPCMessage<T = unknown> {
  type: MessageType | string;
  payload?: T;
  timestamp?: number;
}

/**
 * Send a one-off message to the background service worker.
 */
export async function sendToSW<T = unknown, R = unknown>(msg: IPCMessage<T>): Promise<R | null> {
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
    console.warn('[sidecar/ipc] chrome.runtime.sendMessage not available');
    return null;
  }
  try {
    const response = await chrome.runtime.sendMessage({
      ...msg,
      timestamp: msg.timestamp ?? Date.now(),
    });
    return response as R;
  } catch (err) {
    console.warn('[sidecar/ipc] sendToSW failed:', err);
    return null;
  }
}

/**
 * Convenience message builders
 */
export const sidecarIPC = {
  sendReady: () => sendToSW({ type: MSG.SIDECAR_READY }),
  sendOpen: () => sendToSW({ type: MSG.SIDECAR_OPEN }),
  sendClose: () => sendToSW({ type: MSG.SIDECAR_CLOSE }),
  ask: (
    question: string,
    context?: { url?: string; title?: string; selection?: string },
    conversationId?: string,
  ) =>
    sendToSW({
      type: MSG.USER_ASK,
      payload: {
        conversationId,
        question,
        context,
      },
    }),
  cancel: (taskId?: string, conversationId?: string) =>
    sendToSW({
      type: MSG.USER_CANCEL,
      payload: { taskId, conversationId },
    }),
};
