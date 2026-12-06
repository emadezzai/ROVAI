import { useCallback, useRef } from 'react';
import { useConversation } from '../state/store';
import { MSG } from '../../shared/ipc/types';
import type { ToolCall, Citation, Message, TurnSkillAttribution } from '../state/types';

export function useStreaming() {
  const { state, dispatch } = useConversation();
  const currentAssistantMsgIdRef = useRef<string | null>(null);

  const startAssistantMessage = useCallback(
    (id?: string, extra?: Partial<Message>): string => {
      const msgId = id || `asst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      currentAssistantMsgIdRef.current = msgId;

      dispatch({
        type: 'ADD_MESSAGE',
        payload: {
          id: msgId,
          role: 'assistant',
          content: '',
          status: 'streaming',
          timestamp: Date.now(),
          ...extra,
        },
      });
      dispatch({ type: 'SET_STREAMING', payload: true });
      return msgId;
    },
    [dispatch],
  );

  const handleStreamEvent = useCallback(
    (event: {
      type: string;
      payload?: unknown;
      token?: string;
      chunk?: string;
      content?: string;
      id?: string;
      citations?: Citation[];
      toolCall?: ToolCall;
      toolResult?: { id: string; result?: unknown; status: ToolCall['status']; error?: string };
      screenshot?: { id: string; dataUrl: string };
      error?: string;
    }) => {
      const { type, payload } = event;

      switch (type) {
        case MSG.ASSISTANT_TOKEN:
        case 'ASSISTANT_TOKEN': {
          let token = event.token || event.chunk;
          const pObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
          if (token === undefined && typeof payload === 'string') {
            token = payload;
          } else if (token === undefined && pObj && typeof pObj.token === 'string') {
            token = pObj.token;
          }

          if (token !== undefined) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) {
              msgId = startAssistantMessage();
            }
            dispatch({
              type: 'APPEND_TO_MESSAGE',
              payload: { id: msgId, chunk: token },
            });
          }
          break;
        }

        case MSG.ASSISTANT_DONE:
        case 'ASSISTANT_DONE': {
          const msgId = currentAssistantMsgIdRef.current;
          const pObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
          const finalContent = event.content || (pObj?.content as string | undefined);
          const citations = event.citations || (pObj?.citations as Citation[] | undefined);

          dispatch({
            type: 'COMPLETE_MESSAGE',
            payload: {
              id: msgId || '',
              content: finalContent,
              citations,
            },
          });
          dispatch({ type: 'SET_STREAMING', payload: false });
          currentAssistantMsgIdRef.current = null;
          break;
        }

        case 'TOOL_CALL':
        case MSG.CALL_TOOL: {
          const toolCall = (event.toolCall || payload) as ToolCall;
          if (toolCall) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) {
              msgId = startAssistantMessage();
            }
            dispatch({
              type: 'ADD_TOOL_CALL',
              payload: {
                messageId: msgId,
                toolCall: {
                  ...toolCall,
                  status: toolCall.status || 'running',
                  startTime: toolCall.startTime || Date.now(),
                },
              },
            });
          }
          break;
        }

        case MSG.SKILL_ACTIVATED:
        case 'SKILL_ACTIVATED': {
          const ev = event as unknown as Partial<TurnSkillAttribution>;
          if (ev.slug && ev.name) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) msgId = startAssistantMessage();
            dispatch({
              type: 'SET_TURN_SKILL',
              payload: {
                messageId: msgId,
                skill: {
                  slug: ev.slug,
                  name: ev.name,
                  reason: ev.reason,
                  by: ev.by ?? 'agent',
                  status: ev.status ?? 'active',
                },
              },
            });
          }
          break;
        }

        case 'BROWSER_TASK_PROGRESS_SCREENSHOT': {
          const shot = payload as { dataUrl?: string; step?: number; taskId?: string };
          if (shot?.dataUrl) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) msgId = startAssistantMessage();
            // Keyed 'progress' — keeps only the latest frame in memory.
            dispatch({
              type: 'ADD_SCREENSHOT',
              payload: { messageId: msgId, id: 'progress', dataUrl: shot.dataUrl },
            });
          }
          break;
        }

        case 'SCREENSHOT_CAPTURED': {
          const shot = (event.screenshot || payload) as { id?: string; dataUrl?: string };
          if (shot?.id && shot?.dataUrl) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) msgId = startAssistantMessage();
            dispatch({
              type: 'ADD_SCREENSHOT',
              payload: { messageId: msgId, id: shot.id, dataUrl: shot.dataUrl },
            });
          }
          break;
        }

        case 'PAGE_IMAGES':
        case 'PAGE_MEDIA': {
          const evAny = event as Record<string, unknown>;
          const pAny = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
          const imgs = ((evAny.images || pAny.images || []) as Array<{ id: string; src: string }>);
          const vids = ((evAny.videos || pAny.videos || []) as Array<{
            id: string;
            kind: string;
            src: string;
            poster?: string;
            title?: string;
          }>);
          if (imgs.length || vids.length) {
            let msgId = currentAssistantMsgIdRef.current;
            if (!msgId) msgId = startAssistantMessage();
            const currentMsg = state.messages.find((m) => m.id === msgId);
            const existingScreenshots = currentMsg?.screenshots || {};
            for (const img of imgs) {
              if (img?.id && img?.src && !existingScreenshots[img.id]) {
                dispatch({
                  type: 'ADD_SCREENSHOT',
                  payload: { messageId: msgId, id: img.id, dataUrl: img.src },
                });
              }
            }
            for (const v of vids) {
              if (v?.id && v?.src) {
                dispatch({
                  type: 'ADD_MEDIA',
                  payload: {
                    messageId: msgId,
                    id: v.id,
                    item: {
                      kind: (v.kind as 'video' | 'youtube' | 'vimeo') || 'video',
                      src: v.src,
                      poster: v.poster,
                      title: v.title,
                    },
                  },
                });
              }
            }
          }
          break;
        }

        case 'TOOL_RESULT': {
          const res = (event.toolResult || payload) as {
            id: string;
            result?: unknown;
            status?: ToolCall['status'];
            error?: string;
          };
          if (res && res.id) {
            dispatch({
              type: 'UPDATE_TOOL_CALL',
              payload: {
                id: res.id,
                result: res.result,
                status: res.status || 'complete',
                error: res.error,
              },
            });
          }
          break;
        }

        case MSG.ERROR:
        case 'ERROR': {
          const pObj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
          const errorMsg = event.error || (pObj?.message as string | undefined) || String(payload || 'Unknown error');
          const msgId = currentAssistantMsgIdRef.current;
          if (msgId) {
            const existing = state.messages.find((m) => m.id === msgId);
            const fallbackContent =
              existing && existing.content.trim()
                ? undefined
                : `⚠️ ${errorMsg}`;
            dispatch({
              type: 'COMPLETE_MESSAGE',
              payload: { id: msgId, ...(fallbackContent ? { content: fallbackContent } : {}) },
            });
          }
          dispatch({ type: 'SET_ERROR', payload: errorMsg });
          dispatch({ type: 'SET_STREAMING', payload: false });
          currentAssistantMsgIdRef.current = null;
          break;
        }
      }
    },
    [dispatch, startAssistantMessage],
  );

  const cancelStream = useCallback(() => {
    const msgId = currentAssistantMsgIdRef.current;
    if (msgId) {
      dispatch({
        type: 'COMPLETE_MESSAGE',
        payload: { id: msgId },
      });
    }
    dispatch({ type: 'SET_STREAMING', payload: false });
    currentAssistantMsgIdRef.current = null;
  }, [dispatch]);

  return {
    isStreaming: state.isStreaming,
    startAssistantMessage,
    handleStreamEvent,
    cancelStream,
  };
}
