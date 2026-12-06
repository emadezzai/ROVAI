import { createScopedLogger } from '../../shared/logger';
import { handle as handleOverlay } from './overlay';
import { state, getAgentInstance } from '../state';

const log = createScopedLogger('handlers/browser-task');

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`browserTask ${msg.type}`, msg.payload);
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};

  if (msg.type === 'BROWSER_TASK_PAUSE_RESUME') {
    const taskId = (payload.taskId as string) || state.currentTaskId;
    const task = taskId ? getAgentInstance(taskId) : undefined;
    if (task) {
      if (task.status === 'running') {
        task.pause();
      } else {
        task.resume();
      }
    }
    return handleOverlay(msg, sender);
  }

  if (msg.type === 'BROWSER_TASK_STOP') {
    const taskId = (payload.taskId as string) || state.currentTaskId;
    const task = taskId ? getAgentInstance(taskId) : undefined;
    if (task) {
      task.abort((payload.reason as string) || 'Stopped via browser task control');
    }
    return handleOverlay(msg, sender);
  }

  if (
    msg.type.startsWith('OVERLAY_') ||
    msg.type === 'BROWSER_TASK_COMPLETE' ||
    msg.type === 'BROWSER_TASK_PROGRESS_SCREENSHOT'
  ) {
    return handleOverlay(msg, sender);
  }

  return { ok: true, echoedType: msg.type, payload: msg.payload };
}
