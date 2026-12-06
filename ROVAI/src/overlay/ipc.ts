import { MSG } from '../shared/ipc/types';

export type OverlayStatus =
  | 'idle'
  | 'Thinking'
  | 'Searching'
  | 'Reading'
  | 'Reading_page'
  | 'Reading page'
  | 'Clicking'
  | 'Typing'
  | 'Scrolling'
  | 'Finding_elements'
  | 'Finding elements'
  | 'Taking_screenshot'
  | 'Taking screenshot'
  | 'Dragging'
  | 'Working'
  | 'Waiting'
  | 'Done'
  | 'Taking_control'
  | 'Taking control'
  | string;

export interface OverlayTaskStatusUpdatePayload {
  status: OverlayStatus;
  taskId?: string;
  query?: string;
}

export interface OverlayTaskStopPayload {
  is_paused?: boolean;
  taskId?: string;
}

export interface OverlayClickFeedbackPayload {
  x: number;
  y: number;
}

export interface OverlayMessage {
  type: string;
  payload?: unknown;
}

export function sendPauseResume(port?: chrome.runtime.Port | null): void {
  const msg = { type: MSG.BROWSER_TASK_PAUSE_RESUME };
  if (port) {
    try {
      port.postMessage(msg);
      return;
    } catch {
      /* fallback to sendMessage */
    }
  }
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    chrome.runtime.sendMessage(msg).catch(() => {});
  }
}
