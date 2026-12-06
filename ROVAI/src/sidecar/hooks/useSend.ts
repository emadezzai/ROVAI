import { useCallback, type Dispatch, type MutableRefObject } from 'react';
import { toast } from '../../shared/ui/ToastProvider';
import { composeCommentMessage } from '../lib/comments';
import { sendToSW, MSG } from '../ipc';
import { analytics, counters, EVENTS } from '../../shared/analytics';
import type { Action, Message, QuoteComment, SelectionContext } from '../state/types';
import type { Skill } from '../../shared/skills/registry';

export function useSend(params: {
  dispatch: Dispatch<Action>;
  locale: 'ar' | 'en';
  hasApiKey: boolean;
  activeSkillId: string | null;
  comments: QuoteComment[];
  selection: SelectionContext | null;
  skills: Skill[];
  activeTabIdRef: MutableRefObject<number | null>;
  conversationIdRef: MutableRefObject<string | null>;
  lastQuestionRef: MutableRefObject<string>;
  clearSelection: () => void;
  startAssistantMessage: (id?: string, extra?: Partial<Message>) => string;
  cancelStream: () => void;
  sendPortMessage: (msg: unknown) => void;
  setStreamCapError: (v: string | null) => void;
  setInterrupted: (v: boolean) => void;
}) {
  const {
    dispatch,
    locale,
    hasApiKey,
    activeSkillId,
    comments,
    selection,
    skills,
    activeTabIdRef,
    conversationIdRef,
    lastQuestionRef,
    clearSelection,
    startAssistantMessage,
    cancelStream,
    sendPortMessage,
    setStreamCapError,
    setInterrupted,
  } = params;

  const handleSend = useCallback(
    async (
      text: string,
      opts?: {
        selection?: SelectionContext | null;
        attachments?: Array<{ dataUrl?: string; url?: string; name?: string }>;
        skillId?: string;
        explicitNoSkill?: boolean;
        replaceTurnOf?: string;
        hidden?: boolean;
        promptTitle?: string;
        isPrompt?: boolean;
        isolated?: boolean;
        readOnly?: boolean;
        courseSessionId?: string;
        courseLessonIdx?: number;
        workflowStartAt?: number;
        workflowRetryAgent?: boolean;
        skillArgs?: Record<string, string>;
      },
    ) => {
      const atts = (opts?.attachments || []).filter((a) => a.dataUrl || a.url);
      const explicitNoSkill = opts?.explicitNoSkill === true;
      const skillId = explicitNoSkill ? undefined : opts?.skillId ?? activeSkillId ?? undefined;
      const usedSkill = skillId ? skills.find((s) => s.id === skillId) : undefined;

      let configured = hasApiKey;
      if (!configured && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        try {
          const status = (await chrome.runtime.sendMessage({
            type: MSG.SETTINGS_API_KEY_STATUS,
          })) as { ok?: boolean; data?: { configured?: boolean } } | undefined;
          configured = Boolean(status?.ok && status.data?.configured);
        } catch {
          configured = false;
        }
      }

      if (!configured) {
        toast('error', locale === 'ar' ? 'مطلوب مزود ذكاء اصطناعي' : 'AI provider required', {
          description:
            locale === 'ar'
              ? 'افتح الإعدادات لإضافة مزود ذكاء اصطناعي قبل بدء المحادثة.'
              : 'Open Settings to add an AI provider before chatting.',
          action: {
            label: locale === 'ar' ? 'افتح الإعدادات' : 'Open Settings',
            onClick: () => {
              if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
                chrome.runtime.openOptionsPage();
              }
            },
          },
          duration: 8000,
        });
        return;
      }

      const queuedComments = comments;
      const composed = composeCommentMessage(queuedComments, text, locale);
      if (queuedComments.length) dispatch({ type: 'CLEAR_COMMENTS' });

      if (opts?.replaceTurnOf) {
        dispatch({ type: 'COLLAPSE_MESSAGE', payload: { id: opts.replaceTurnOf } });
      } else {
        const userMsgId = `user-${Date.now()}`;
        dispatch({
          type: 'ADD_MESSAGE',
          payload: {
            id: userMsgId,
            role: 'user',
            content: composed,
            status: 'complete',
            timestamp: Date.now(),
            hidden: opts?.hidden ?? false,
            ephemeral: opts?.isolated ?? false,
            promptTitle: opts?.promptTitle,
            isPrompt: opts?.isPrompt,
            skill: usedSkill
              ? { slug: usedSkill.slug, name: usedSkill.name, icon: usedSkill.icon }
              : undefined,
            attachments: atts.length
              ? atts.map((a) => ({
                  type: 'image' as const,
                  data: a.dataUrl,
                  url: a.url,
                  mimeType: a.dataUrl?.match(/^data:([^;]+);/)?.[1] || 'image/png',
                  name: a.name,
                }))
              : undefined,
          },
        });
      }

      const asstMsgId = startAssistantMessage(
        undefined,
        opts?.courseSessionId
          ? { courseSessionId: opts.courseSessionId, courseLessonIdx: opts.courseLessonIdx }
          : undefined,
      );
      atts.forEach((a, i) => {
        if (a.dataUrl) {
          dispatch({
            type: 'ADD_SCREENSHOT',
            payload: { messageId: asstMsgId, id: String(i + 1), dataUrl: a.dataUrl },
          });
        }
      });

      const activeSel = opts?.selection !== undefined ? opts.selection : selection;
      let contextPayload:
        | { selection?: string; url?: string; title?: string; tabId?: number }
        | undefined = activeSel
        ? { selection: activeSel.text, url: activeSel.url, title: activeSel.title }
        : undefined;

      let askTabId: number | undefined =
        activeTabIdRef.current != null ? activeTabIdRef.current : undefined;
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        try {
          const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (activeTab?.id != null && !activeTab.url?.startsWith('chrome-extension://')) {
            askTabId = activeTab.id;
            if (!contextPayload) {
              contextPayload = { url: activeTab.url, title: activeTab.title || '' };
            }
          }
        } catch {
          // fallback to bound tab
        }
      }
      if (contextPayload && askTabId != null) contextPayload.tabId = askTabId;

      setStreamCapError(null);
      setInterrupted(false);
      lastQuestionRef.current = text;
      let conversationId = conversationIdRef.current;
      if (!conversationId) {
        conversationId = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        conversationIdRef.current = conversationId;
        dispatch({ type: 'SET_CONVERSATION_ID', payload: { conversationId } });
      }

      const askMsg = {
        type: MSG.USER_ASK,
        payload: {
          conversationId,
          question: composed,
          tabId: askTabId,
          context: contextPayload,
          images: atts.length ? atts : undefined,
          skillId: explicitNoSkill ? 'none' : skillId,
          explicitNoSkill,
          replaceTurnOf: opts?.replaceTurnOf,
          workflowStartAt: opts?.workflowStartAt,
          workflowRetryAgent: opts?.workflowRetryAgent,
          skillArgs: opts?.skillArgs,
          isolated: opts?.isolated ?? false,
          readOnly: opts?.readOnly ?? false,
        },
      };

      sendPortMessage(askMsg);
      const askRes = (await sendToSW(askMsg)) as
        | { ok?: boolean; code?: string; error?: string }
        | undefined;
      if (askRes && askRes.ok === false) {
        cancelStream();
        const msg =
          askRes.code === 'too-many-streams'
            ? locale === 'ar'
              ? 'الحد الأقصى ٣ محادثات نشطة في نفس الوقت (too-many-streams). أوقف واحدة قبل بدء أخرى.'
              : 'Maximum 3 concurrent streams reached (too-many-streams). Stop one before starting another.'
            : askRes.error || 'Unable to start stream';
        setStreamCapError(msg);
      }

      analytics.track(EVENTS.MESSAGE_SENT, { length: text.length }).catch(() => {});
      counters.increment('messages_sent').catch(() => {});

      if (activeSel) clearSelection();
    },
    [
      activeSkillId,
      activeTabIdRef,
      cancelStream,
      clearSelection,
      comments,
      conversationIdRef,
      dispatch,
      hasApiKey,
      lastQuestionRef,
      locale,
      selection,
      sendPortMessage,
      setInterrupted,
      setStreamCapError,
      skills,
      startAssistantMessage,
    ],
  );

  const handleCancel = useCallback(() => {
    cancelStream();
    const payload = conversationIdRef.current
      ? { conversationId: conversationIdRef.current }
      : undefined;
    sendPortMessage({ type: MSG.USER_CANCEL, payload });
    sendToSW({ type: MSG.USER_CANCEL, payload }).catch(() => {});
  }, [cancelStream, conversationIdRef, sendPortMessage]);

  const handlePromptAnswer = useCallback(
    (promptId: string, answer: string) => {
      sendToSW({ type: 'USER_PROMPT_ANSWER', payload: { promptId, answer } }).catch(() => {});
      dispatch({ type: 'SET_PENDING_PROMPT', payload: null });
    },
    [dispatch],
  );

  const handlePromptDismiss = useCallback(
    (promptId: string) => {
      sendToSW({ type: 'CANCEL_USER_PROMPT', payload: { promptId } }).catch(() => {});
      dispatch({ type: 'SET_PENDING_PROMPT', payload: null });
    },
    [dispatch],
  );

  const handleAddComment = useCallback(
    (comment: QuoteComment) => {
      dispatch({ type: 'ADD_COMMENT', payload: comment });
    },
    [dispatch],
  );

  return {
    handleSend,
    handleCancel,
    handlePromptAnswer,
    handlePromptDismiss,
    handleAddComment,
  };
}
