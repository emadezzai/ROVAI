import { MSG } from '../../shared/ipc/types';
import { broadcast } from '../state';
import type { AgentEvent } from '../agent/types';

export interface ChatSinkState {
  accumulatedText: string;
  toolCallsRan: boolean;
  screenshotCounter: number;
  completionSummary: string;
}

export function createChatSink(opts: {
  conversationId: string;
  tabId?: number;
}): {
  sink: (event: AgentEvent) => void;
  state: ChatSinkState;
} {
  const { conversationId, tabId } = opts;
  const state: ChatSinkState = {
    accumulatedText: '',
    toolCallsRan: false,
    screenshotCounter: 0,
    completionSummary: '',
  };

  const emit = (payload: Record<string, unknown>) => {
    const msg = { ...payload, conversationId };
    const sentSidecar = broadcast('sidecar', msg, { fallbackToRuntime: false });
    const sentNtp = broadcast('ntp', msg, { fallbackToRuntime: false });
    if (sentSidecar + sentNtp === 0) {
      broadcast('sidecar', msg, { fallbackToRuntime: true });
    }
  };

  const sink = (event: AgentEvent) => {
    switch (event.type) {
      case 'token':
        state.accumulatedText += event.text;
        emit({ type: MSG.ASSISTANT_TOKEN, token: event.text, tabId });
        break;
      case 'tool_call':
        state.toolCallsRan = true;
        emit({
          type: 'TOOL_CALL',
          tabId,
          toolCall: { id: event.id, name: event.name, args: event.args, status: 'running' },
        });
        break;
      case 'tool_result': {
        const raw = event.result as { dataUrl?: unknown; summary?: unknown } | undefined;
        if (event.name === 'task_complete' && raw && typeof raw.summary === 'string') {
          state.completionSummary = raw.summary;
        }
        const dataUrl =
          raw && typeof raw === 'object' && typeof raw.dataUrl === 'string'
            ? raw.dataUrl
            : undefined;
        if (dataUrl && /^data:image\//.test(dataUrl)) {
          state.screenshotCounter += 1;
          const shotId = String(state.screenshotCounter);
          emit({ type: 'SCREENSHOT_CAPTURED', tabId, screenshot: { id: shotId, dataUrl } });
          emit({
            type: 'TOOL_RESULT',
            tabId,
            toolResult: {
              id: event.id,
              result: { ...(raw as object), dataUrl: `[screenshot #${shotId}]` },
              status: event.isError ? 'error' : 'complete',
            },
          });
        } else {
          emit({
            type: 'TOOL_RESULT',
            tabId,
            toolResult: {
              id: event.id,
              result: event.result,
              status: event.isError ? 'error' : 'complete',
            },
          });
        }
        break;
      }
      case 'screenshot':
        emit({
          type: 'BROWSER_TASK_PROGRESS_SCREENSHOT',
          tabId,
          payload: { taskId: event.taskId, dataUrl: event.dataUrl, step: event.step },
        });
        break;
      case 'skill_activated':
        emit({ ...event.event, tabId });
        break;
      case 'error':
        emit({ type: MSG.ERROR, tabId, payload: { message: event.error } });
        break;
      default:
        break;
    }
  };

  return { sink, state };
}
