import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject } from 'react';
import { usePort } from './usePort';
import { toast } from '../../shared/ui/ToastProvider';
import { analytics, EVENTS } from '../../shared/analytics';
import { sendToSW, MSG } from '../ipc';
import type { Action, Message, SelectionContext, WorkflowRunState } from '../state/types';
import { handleSkillStreamEvent } from './skillStreamHandlers';
import type { VideoStudyPayload } from '../../shared/types/study';
import type { CourseSession } from './useCourseStudy';
import { VIDEO_SESSION_KEY } from './useVideoStudy';
import type { SendFn } from './useStudyBridge';

export function useStreamEvents(params: {
  dispatch: Dispatch<Action>;
  locale: 'ar' | 'en';
  selection: SelectionContext | null;
  messagesRef: MutableRefObject<Message[]>;
  conversationIdRef: MutableRefObject<string | null>;
  handleSendRef: MutableRefObject<SendFn | null>;
  startVideoRef: MutableRefObject<((p: VideoStudyPayload) => Promise<void>) | null>;
  restoreVideoSessionRef: MutableRefObject<((s: CourseSession) => void) | null>;
  handleNewChat: () => void;
  handleSelectConversation: (id: string) => void;
  handleStreamEvent: (event: { type: string; payload?: unknown; [k: string]: unknown }) => void;
  setInterrupted: (v: boolean) => void;
}) {
  const {
    dispatch,
    locale,
    selection,
    messagesRef,
    conversationIdRef,
    handleSendRef,
    startVideoRef,
    restoreVideoSessionRef,
    handleNewChat,
    handleSelectConversation,
    handleStreamEvent,
    setInterrupted,
  } = params;

  const seenPageAsksRef = useRef<Set<string>>(new Set());
  const workflowRunsRef = useRef<Map<string, WorkflowRunState>>(new Map());
  const seenPageAsk = useCallback((key: string | null) => {
    if (!key) return false;
    if (seenPageAsksRef.current.has(key)) return true;
    seenPageAsksRef.current.add(key);
    return false;
  }, []);

  const isForThisConversation = useCallback((m?: unknown) => {
    if (!m || typeof m !== 'object') return false;
    const rec = m as { conversationId?: string; payload?: { conversationId?: string } };
    const eventConvId = rec.conversationId ?? rec.payload?.conversationId;
    if (!eventConvId || !conversationIdRef.current) return false;
    return eventConvId === conversationIdRef.current;
  }, [conversationIdRef]);

  const onPortMessage = useCallback(
    (msg: unknown) => {
      if (!msg || typeof msg !== 'object') return;
      const m = msg as Record<string, unknown>;

      if (m.type === MSG.SIDECAR_READY) {
        const payload = m.payload as { conversationId?: string } | undefined;
        if (conversationIdRef.current) return;
        const conversationId =
          payload?.conversationId || `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (messagesRef.current.length > 0) {
          dispatch({ type: 'SET_CONVERSATION_ID', payload: { conversationId } });
        } else {
          dispatch({ type: 'INIT_CONVERSATION', payload: { conversationId } });
        }
        return;
      }

      if (m.type === MSG.ACTIVE_TAB_CHANGED) return;

      if (m.type === 'TAB_CLUSTER') {
        const p = m.payload as { topic?: string; count?: number } | undefined;
        if (p?.topic && p.count) {
          const isAr = locale === 'ar';
          toast(
            'info',
            isAr ? `${p.count} تابات عن نفس الموضوع` : `${p.count} tabs on the same topic`,
            {
              description: isAr ? `الموضوع: ${p.topic}` : `Topic: ${p.topic}`,
              action: {
                label: isAr ? 'قارنهم' : 'Compare',
                onClick: () =>
                  handleSendRef.current?.(
                    isAr
                      ? `قارن بين التابات المفتوحة عن "${p.topic}" — إيه المشترك وإيه المختلف؟`
                      : `Compare the open tabs about "${p.topic}" — what's common and what differs?`,
                  ),
              },
              duration: 10_000,
            },
          );
        }
        return;
      }

      if (m.type === MSG.USER_SELECTION_CAPTURED) {
        const p = m.payload as { selection?: { text?: string; url?: string; title?: string }; text?: string } | undefined;
        const sel = (p?.selection ?? m.selection ?? p) as
          | { text?: string; url?: string; title?: string }
          | undefined;
        if (sel?.text) {
          dispatch({
            type: 'SET_SELECTION',
            payload: { text: sel.text, url: sel.url, title: sel.title },
          });
        }
        return;
      }

      if (m.type === MSG.INLINE_ASK) {
        const payload = m.payload as { prompt?: string; selection?: SelectionContext } | undefined;
        if (payload?.prompt && handleSendRef.current) {
          if (payload.selection) {
            dispatch({ type: 'SET_SELECTION', payload: payload.selection });
          }
          handleSendRef.current(payload.prompt, { selection: payload.selection ?? null });
        }
        return;
      }

      if (m.type === 'QUICK_ASK' && handleSendRef.current) {
        const payload = m.payload as {
          ts?: number;
          prompt?: string;
          skillId?: string;
          selection?: SelectionContext;
          attachments?: Array<{ dataUrl?: string; url?: string; name?: string }>;
        } | undefined;
        if (seenPageAsk(payload?.ts != null ? `quick-${payload.ts}` : null)) return;
        if (typeof chrome !== 'undefined' && chrome.storage?.session) {
          chrome.storage.session.remove(['pendingQuickAsk']).catch(() => {});
        }
        if (payload?.selection) {
          dispatch({ type: 'SET_SELECTION', payload: payload.selection });
        }
        const prompt =
          typeof payload?.prompt === 'string' && payload.prompt.trim()
            ? payload.prompt.trim()
            : 'لخّص الصفحة دي في نقط قصيرة.';
        handleSendRef.current(prompt, {
          ...(payload?.skillId ? { skillId: payload.skillId } : {}),
          ...(payload?.selection ? { selection: payload.selection } : {}),
          ...(payload?.attachments?.length ? { attachments: payload.attachments } : {}),
        });
        return;
      }

      if (handleSkillStreamEvent(m, dispatch, conversationIdRef, workflowRunsRef)) {
        return;
      }

      if (m.type === MSG.USER_ASK) {
        const payload = m.payload as { question?: string; ts?: number } | undefined;
        const ntpTs = payload?.ts;
        if (payload?.question && handleSendRef.current) {
          if (seenPageAsk(ntpTs != null ? `ntp-${ntpTs}` : null)) return;
          if (typeof chrome !== 'undefined' && chrome.storage?.session) {
            chrome.storage.session.remove(['pendingNtpQuery']).catch(() => {});
          }
          handleSendRef.current(payload.question);
        }
        return;
      }

      if (isForThisConversation(m)) {
        if ((m.type === MSG.ERROR || m.type === 'ERROR') && (m.payload as { code?: string } | undefined)?.code === 'interrupted') {
          setInterrupted(true);
        }
        handleStreamEvent(m as Parameters<typeof handleStreamEvent>[0]);
      }
    },
    [conversationIdRef, dispatch, handleSendRef, handleStreamEvent, isForThisConversation, locale, messagesRef, seenPageAsk, setInterrupted],
  );

  const { send: sendPortMessage } = usePort('sidecar', onPortMessage);

  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  useEffect(() => {
    sendToSW({ type: MSG.SIDECAR_READY }).catch(() => {});
    sendPortMessage({ type: MSG.SIDECAR_READY });
    analytics.track(EVENTS.SIDECAR_OPENED, { source: 'sidecar' }).catch(() => {});
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      chrome.storage.session
        .get([
          'currentSelection',
          'pendingPrompt',
          'pendingImages',
          'pendingNtpQuery',
          'pendingQuickAsk',
          'pendingVideoStudy',
          VIDEO_SESSION_KEY,
        ])
        .then((res) => {
          const stored = res?.currentSelection as SelectionContext | undefined;
          if (stored?.text && !selectionRef.current) {
            dispatch({ type: 'SET_SELECTION', payload: stored });
          }
          const pendingQuick = res?.pendingQuickAsk as {
            ts?: number;
            prompt?: string;
            skillId?: string;
            selection?: SelectionContext;
            attachments?: Array<{ dataUrl?: string; url?: string; name?: string }>;
          } | undefined;
          if (pendingQuick && handleSendRef.current && !seenPageAsk(pendingQuick.ts != null ? `quick-${pendingQuick.ts}` : null)) {
            chrome.storage.session.remove(['pendingQuickAsk']).catch(() => {});
            if (pendingQuick.selection) {
              dispatch({ type: 'SET_SELECTION', payload: pendingQuick.selection });
            }
            const prompt = pendingQuick.prompt?.trim() || 'لخّص الصفحة دي في نقط قصيرة.';
            setTimeout(() => {
              handleSendRef.current?.(prompt, {
                ...(pendingQuick.skillId ? { skillId: pendingQuick.skillId } : {}),
                ...(pendingQuick.selection ? { selection: pendingQuick.selection } : {}),
                ...(pendingQuick.attachments?.length ? { attachments: pendingQuick.attachments } : {}),
              });
            }, 0);
          }
          const pendingNtp = res?.pendingNtpQuery as { question?: string; ts?: number } | undefined;
          if (
            pendingNtp?.question &&
            Date.now() - (pendingNtp.ts ?? 0) < 15_000 &&
            !seenPageAsk(`ntp-${pendingNtp.ts ?? ''}`)
          ) {
            chrome.storage.session.remove(['pendingNtpQuery']).catch(() => {});
            handleSendRef.current?.(pendingNtp.question);
          }

          const pending = res?.pendingPrompt as
            | { prompt?: string; ts?: number; promptLabel?: string }
            | undefined;
          if (
            pending?.prompt &&
            Date.now() - (pending.ts ?? 0) < 15_000 &&
            !seenPageAsk(`ctx-${pending.ts ?? ''}`)
          ) {
            chrome.storage.session.remove(['pendingPrompt', 'pendingImages']).catch(() => {});
            const pImages = res?.pendingImages as string[] | undefined;
            const attachments = Array.isArray(pImages) && pImages.length
              ? pImages.filter((i) => typeof i === 'string').map((dataUrl) => ({ dataUrl }))
              : undefined;
            handleSendRef.current?.(pending.prompt, {
              selection: stored ?? null,
              attachments,
              promptTitle: pending.promptLabel || 'البرومبت: اشرح الدرس',
              isPrompt: true,
            });
          }

          const pendingVideo = res?.pendingVideoStudy as VideoStudyPayload | undefined;
          if (
            pendingVideo &&
            Date.now() - (pendingVideo.ts ?? 0) < 30_000 &&
            !seenPageAsk(`video-${pendingVideo.ts ?? ''}`)
          ) {
            chrome.storage.session.remove(['pendingVideoStudy']).catch(() => {});
            void startVideoRef.current?.(pendingVideo);
          }

          const savedVideo = res?.[VIDEO_SESSION_KEY] as CourseSession | undefined;
          if (savedVideo && savedVideo.status !== 'done' && !pendingVideo) {
            restoreVideoSessionRef.current?.(savedVideo);
          }
        })
        .catch(() => {});
    }
  }, [dispatch, handleSendRef, restoreVideoSessionRef, seenPageAsk, sendPortMessage, startVideoRef]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;

    const runtimeListener = (
      msg: {
        type?: string;
        payload?: {
          prompt?: string;
          selection?: SelectionContext;
          skillId?: string;
          attachments?: Array<{ dataUrl?: string; url?: string; name?: string }>;
        };
      },
      sender?: chrome.runtime.MessageSender,
    ) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === MSG.INLINE_ASK && msg.payload?.prompt && handleSendRef.current) {
        if (msg.payload.selection) {
          dispatch({ type: 'SET_SELECTION', payload: msg.payload.selection });
        }
        handleSendRef.current(msg.payload.prompt, { selection: msg.payload.selection ?? null });
        return;
      }

      if (msg.type === 'QUICK_ASK' && handleSendRef.current) {
        const quickTs = (msg.payload as { ts?: number } | undefined)?.ts;
        if (seenPageAsk(quickTs != null ? `quick-${quickTs}` : null)) return;
        if (typeof chrome !== 'undefined' && chrome.storage?.session) {
          chrome.storage.session.remove(['pendingQuickAsk']).catch(() => {});
        }
        if (msg.payload?.selection) {
          dispatch({ type: 'SET_SELECTION', payload: msg.payload.selection });
        }
        const prompt =
          typeof msg.payload?.prompt === 'string' && msg.payload.prompt.trim()
            ? msg.payload.prompt.trim()
            : 'لخّص الصفحة دي في نقط قصيرة.';
        handleSendRef.current(prompt, {
          ...(msg.payload?.skillId ? { skillId: msg.payload.skillId } : {}),
          ...(msg.payload?.selection ? { selection: msg.payload.selection } : {}),
          ...(msg.payload?.attachments?.length ? { attachments: msg.payload.attachments } : {}),
        });
        return;
      }

      if (msg.type === 'CONTEXT_ASK' && msg.payload?.prompt && handleSendRef.current) {
        const askTs = (msg.payload as { ts?: number }).ts;
        if (seenPageAsk(askTs != null ? `ctx-${askTs}` : null)) return;
        if (typeof chrome !== 'undefined' && chrome.storage?.session) {
          chrome.storage.session.remove(['pendingPrompt', 'pendingImages']).catch(() => {});
        }
        if (msg.payload.selection) {
          dispatch({ type: 'SET_SELECTION', payload: msg.payload.selection });
        }
        const pImages = (msg.payload as { images?: string[] }).images;
        const attachments = Array.isArray(pImages) && pImages.length
          ? pImages.filter((i) => typeof i === 'string').map((dataUrl) => ({ dataUrl }))
          : undefined;
        const promptLabel = (msg.payload as { promptLabel?: string }).promptLabel;
        handleSendRef.current(msg.payload.prompt, {
          selection: msg.payload.selection ?? null,
          attachments,
          promptTitle: promptLabel || 'البرومبت: اشرح الدرس',
          isPrompt: true,
        });
        return;
      }

      if (handleSkillStreamEvent(msg as unknown as Record<string, unknown>, dispatch, conversationIdRef, workflowRunsRef)) {
        return;
      }

      if (msg.type === 'STUDY_VIDEO' && msg.payload && startVideoRef.current) {
        const studyTs = (msg.payload as { ts?: number }).ts;
        if (seenPageAsk(studyTs != null ? `video-${studyTs}` : null)) return;
        if (typeof chrome !== 'undefined' && chrome.storage?.session) {
          chrome.storage.session.remove(['pendingVideoStudy']).catch(() => {});
        }
        void startVideoRef.current(msg.payload as VideoStudyPayload);
        return;
      }

      if (msg.type === 'PROMPT_USER_QUESTION' && msg.payload) {
        const p = msg.payload as { promptId?: string; taskId?: string; question?: string };
        if (p.promptId && p.question) {
          dispatch({
            type: 'SET_PENDING_PROMPT',
            payload: { promptId: p.promptId, taskId: p.taskId, question: p.question },
          });
        }
        return;
      }

      if (msg.type === 'TOGGLE_VOICE') {
        window.dispatchEvent(new CustomEvent('rovai:toggle-voice'));
        return;
      }

      if (msg.type === 'NEW_CHAT') {
        handleNewChat();
        return;
      }

      if (msg.type === 'OPEN_CONVERSATION' && msg.payload) {
        const convId = (msg.payload as { conversationId?: string }).conversationId;
        if (convId) void handleSelectConversation(convId);
        return;
      }

      if (msg.type === 'READ_PAGE' && (msg.payload as { tabId?: number } | undefined)?.tabId != null) {
        const tabId = (msg.payload as { tabId: number }).tabId;
        void chrome.tabs
          .sendMessage(tabId, { type: MSG.GET_CONTENT })
          .then((res: { innerText?: string; title?: string } | undefined) => {
            const text = (res?.innerText || '').trim().slice(0, 2800);
            if (!text) return;
            const spoken = `${res?.title ? `${res.title}. ` : ''}${text}`;
            sendToSW({ type: 'VOICE_SPEAK_TEXT', payload: { text: spoken } }).catch(() => {});
          })
          .catch(() => {});
        return;
      }

      if (msg.type === MSG.ACTIVE_TAB_CHANGED) return;

      if (sender?.tab != null) return;
      if (
        msg.type === MSG.ASSISTANT_TOKEN ||
        msg.type === MSG.ASSISTANT_DONE ||
        msg.type === MSG.SKILL_ACTIVATED ||
        msg.type === MSG.CALL_TOOL ||
        msg.type === 'TOOL_CALL' ||
        msg.type === 'TOOL_RESULT' ||
        msg.type === 'SCREENSHOT_CAPTURED' ||
        msg.type === 'BROWSER_TASK_PROGRESS_SCREENSHOT' ||
        msg.type === 'PAGE_IMAGES' ||
        msg.type === 'PAGE_MEDIA' ||
        msg.type === MSG.ERROR
      ) {
        if (isForThisConversation(msg as Record<string, unknown>)) {
          if (
            msg.type === MSG.ERROR &&
            (msg.payload as { code?: string } | undefined)?.code === 'interrupted'
          ) {
            setInterrupted(true);
          }
          handleStreamEvent(msg as Parameters<typeof handleStreamEvent>[0]);
        }
      }
    };

    chrome.runtime.onMessage.addListener(runtimeListener);
    return () => {
      chrome.runtime.onMessage.removeListener(runtimeListener);
    };
  }, [dispatch, handleNewChat, handleSelectConversation, handleSendRef, handleStreamEvent, isForThisConversation, seenPageAsk, setInterrupted, startVideoRef]);

  return { sendPortMessage };
}
