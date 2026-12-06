// Desktop notifications for agent task & scheduled skill run completion.
// chrome.notifications — only fired when the task actually ran (not for chat).

import { MSG } from '../shared/ipc/types';
import { createScopedLogger } from '../shared/logger';
import { openSidePanelForTab } from './sidepanel';
import { broadcast } from './state';

const log = createScopedLogger('notify');

export const PENDING_RESULTS_RUN_KEY = 'pendingOpenResultsRunId';

export interface TaskNotification {
  taskId: string;
  runId?: string;
  title: string;
  body: string;
  ok: boolean;
}

export function sanitizeScheduleBody(raw: string): string {
  return String(raw || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function notifyTaskDone(n: TaskNotification): void {
  if (typeof chrome === 'undefined' || !chrome.notifications?.create) return;

  const isScheduledRun = Boolean(n.runId);
  const id = isScheduledRun ? `sched-run-${n.runId}` : `agent-task-${n.taskId}`;
  const message = isScheduledRun ? sanitizeScheduleBody(n.body) : n.body.slice(0, 300);
  try {
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: n.title.slice(0, 120),
      message,
      priority: n.ok ? 0 : 1,
    });
  } catch (err) {
    log.warn('notification failed:', err);
  }
}

export async function handleNotificationClick(notifId: string): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.notifications) return;

  if (notifId.startsWith('sched-run-')) {
    const runId = notifId.slice('sched-run-'.length);
    await chrome.storage?.session?.set?.({ [PENDING_RESULTS_RUN_KEY]: runId }).catch(() => {});
    broadcast('sidecar', {
      type: MSG.SKILL_RUN_STATE,
      payload: { openResults: true, runId },
    });
    if (chrome.tabs?.query) {
      const [active] = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => [])) ?? [];
      if (active?.id != null) {
        await openSidePanelForTab(active.id).catch(() => {});
      }
    }
    chrome.notifications.clear(notifId);
    return;
  }

  if (notifId.startsWith('agent-task-')) {
    chrome.notifications.clear(notifId);
  }
}

export function initNotificationClicks(): void {
  if (typeof chrome === 'undefined' || !chrome.notifications?.onClicked) return;
  chrome.notifications.onClicked.addListener((notifId) => {
    void handleNotificationClick(notifId);
  });
}
