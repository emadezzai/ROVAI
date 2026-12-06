import { createContext, useContext, useReducer, useEffect, createElement } from 'react';
import type { ConversationState, Action, ThemeMode } from './types';

export const initialState: ConversationState = {
  conversationId: null,
  messages: [],
  isStreaming: false,
  error: null,
  currentTaskId: null,
  selection: null,
  theme: 'system',
  locale: 'en',
  activeTabId: null,
  conversationsByTab: {},
  conversationIdByTab: {},
  activeSkillId: null,
  skillByTurn: {},
  comments: [],
  pendingPrompt: null,
  pendingApproval: null,
  skillLock: null,
  workflowRun: null,
  recorder: null,
};

export function conversationReducer(
  state: ConversationState,
  action: Action,
): ConversationState {
  switch (action.type) {
    case 'INIT_CONVERSATION':
      return {
        ...state,
        conversationId: action.payload.conversationId,
        messages: [],
        error: null,
        isStreaming: false,
        comments: [],
      };

    case 'SET_CONVERSATION_ID':
      // Bind an id without touching the thread — for adopting the SW's id
      // when the user already sent messages before READY arrived.
      if (state.conversationId) return state;
      return { ...state, conversationId: action.payload.conversationId };

    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: [...state.messages, action.payload],
        error: null,
      };

    case 'APPEND_TO_MESSAGE': {
      const { id, chunk } = action.payload;
      return {
        ...state,
        messages: state.messages.map((msg) =>
          msg.id === id
            ? {
                ...msg,
                content: msg.content + chunk,
                status: 'streaming',
              }
            : msg,
        ),
      };
    }

    case 'COMPLETE_MESSAGE': {
      const { id, content, citations } = action.payload;
      return {
        ...state,
        isStreaming: false,
        messages: state.messages.map((msg) => {
          const isTarget = id ? msg.id === id : msg.status === 'streaming';
          if (!isTarget && msg.status !== 'streaming') return msg;
          return {
            ...msg,
            content: content !== undefined ? content : msg.content,
            citations: citations ?? msg.citations,
            status: 'complete',
          };
        }),
      };
    }

    case 'ADD_TOOL_CALL': {
      const { messageId, toolCall } = action.payload;
      return {
        ...state,
        messages: state.messages.map((msg) => {
          const isTarget = messageId ? msg.id === messageId : msg.role === 'assistant';
          if (!isTarget) return msg;
          const currentCalls = msg.toolCalls ? [...msg.toolCalls] : [];
          return {
            ...msg,
            toolCalls: [...currentCalls, toolCall],
          };
        }),
      };
    }

    case 'UPDATE_TOOL_CALL': {
      const { id, result, status, error } = action.payload;
      return {
        ...state,
        messages: state.messages.map((msg) => {
          if (!msg.toolCalls || msg.toolCalls.length === 0) return msg;
          return {
            ...msg,
            toolCalls: msg.toolCalls.map((tc) =>
              tc.id === id
                ? {
                    ...tc,
                    result: result !== undefined ? result : tc.result,
                    status,
                    error,
                    endTime: Date.now(),
                  }
                : tc,
            ),
          };
        }),
      };
    }

    case 'ADD_SCREENSHOT': {
      const { messageId, id, dataUrl } = action.payload;
      return {
        ...state,
        messages: state.messages.map((msg) => {
          const isTarget = messageId
            ? msg.id === messageId
            : msg.role === 'assistant' && msg.status === 'streaming';
          if (!isTarget) return msg;
          return { ...msg, screenshots: { ...(msg.screenshots || {}), [id]: dataUrl } };
        }),
      };
    }

    case 'SET_ACTIVE_SKILL':
      return { ...state, activeSkillId: action.payload.id };

    case 'SET_TURN_SKILL': {
      const { messageId, skill } = action.payload;
      const targetId =
        messageId ||
        [...state.messages].reverse().find((m) => m.role === 'assistant')?.id;
      if (!targetId) return state;
      return {
        ...state,
        skillByTurn: { ...state.skillByTurn, [targetId]: skill },
        messages: state.messages.map((m) =>
          m.id === targetId ? { ...m, skillAttribution: skill } : m,
        ),
      };
    }

    case 'COLLAPSE_MESSAGE':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === action.payload.id ? { ...m, collapsed: true } : m,
        ),
      };

    case 'SET_PENDING_PROMPT':
      return { ...state, pendingPrompt: action.payload };

    case 'ADD_COMMENT': {
      // Same quote commented twice replaces the earlier note rather than stacking.
      const withoutDuplicate = state.comments.filter(
        (c) => c.quote !== action.payload.quote || c.messageId !== action.payload.messageId,
      );
      return { ...state, comments: [...withoutDuplicate, action.payload] };
    }

    case 'REMOVE_COMMENT':
      return { ...state, comments: state.comments.filter((c) => c.id !== action.payload.id) };

    case 'CLEAR_COMMENTS':
      return { ...state, comments: [] };

    case 'ADD_MEDIA': {
      const { messageId, id, item } = action.payload;
      return {
        ...state,
        messages: state.messages.map((msg) => {
          const isTarget = messageId
            ? msg.id === messageId
            : msg.role === 'assistant' && msg.status === 'streaming';
          if (!isTarget) return msg;
          return { ...msg, media: { ...(msg.media || {}), [id]: item } };
        }),
      };
    }

    case 'SET_STREAMING':
      return {
        ...state,
        isStreaming: action.payload,
      };

    case 'SET_ERROR':
      return {
        ...state,
        error: action.payload,
        isStreaming: false,
      };

    case 'SET_SELECTION':
      return {
        ...state,
        selection: action.payload,
      };

    case 'SET_THEME':
      return {
        ...state,
        theme: action.payload,
      };

    case 'SET_LOCALE':
      return {
        ...state,
        locale: action.payload,
      };

    case 'CLEAR_MESSAGES': {
      const conversationsByTab = { ...state.conversationsByTab };
      if (state.activeTabId != null) {
        conversationsByTab[state.activeTabId] = [];
      }
      return {
        ...state,
        messages: [],
        conversationsByTab,
        error: null,
        activeSkillId: null,
        comments: [],
        isStreaming: false,
      };
    }

    case 'SWITCH_TAB': {
      const { tabId } = action.payload;
      if (tabId === state.activeTabId) return state;
      const conversationsByTab = { ...state.conversationsByTab };
      const conversationIdByTab = { ...state.conversationIdByTab };
      if (state.activeTabId != null) {
        conversationsByTab[state.activeTabId] = state.messages;
        if (state.conversationId) conversationIdByTab[state.activeTabId] = state.conversationId;
      }
      const nextId = conversationIdByTab[tabId] ?? `conv-${tabId}-${Date.now()}`;
      conversationIdByTab[tabId] = nextId;
      return {
        ...state,
        activeTabId: tabId,
        conversationId: nextId,
        conversationsByTab,
        conversationIdByTab,
        messages: conversationsByTab[tabId] ?? [],
        isStreaming: false,
        error: null,
        activeSkillId: null,
        comments: [],
      };
    }

    case 'LOAD_CONVERSATION': {
      const { id, messages } = action.payload;
      const conversationsByTab = { ...state.conversationsByTab };
      const conversationIdByTab = { ...state.conversationIdByTab };
      if (state.activeTabId != null) {
        conversationsByTab[state.activeTabId] = messages;
        conversationIdByTab[state.activeTabId] = id;
      }
      return {
        ...state,
        conversationId: id,
        messages,
        conversationsByTab,
        conversationIdByTab,
        isStreaming: false,
        error: null,
        activeSkillId: null,
        comments: [],
      };
    }

    case 'NEW_CONVERSATION': {
      const { id } = action.payload;
      const conversationsByTab = { ...state.conversationsByTab };
      const conversationIdByTab = { ...state.conversationIdByTab };
      if (state.activeTabId != null) {
        conversationsByTab[state.activeTabId] = [];
        conversationIdByTab[state.activeTabId] = id;
      }
      return {
        ...state,
        conversationId: id,
        messages: [],
        conversationsByTab,
        conversationIdByTab,
        isStreaming: false,
        error: null,
        activeSkillId: null,
        comments: [],
      };
    }

    case 'SET_SKILL_APPROVAL':
      return { ...state, pendingApproval: action.payload };

    case 'SET_SKILL_LOCK':
      return { ...state, skillLock: action.payload };

    case 'SET_WORKFLOW_RUN':
      return { ...state, workflowRun: action.payload };

    case 'SET_RECORDER_STATE':
      return { ...state, recorder: action.payload };

    case 'SET_MESSAGE_SKILL_OUTPUT': {
      const targetId =
        action.payload.messageId ||
        [...state.messages].reverse().find((m) => m.role === 'assistant')?.id;
      if (!targetId) return state;
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === targetId ? { ...m, skillOutput: action.payload } : m,
        ),
      };
    }

    default:
      return state;
  }
}

interface ConversationContextValue {
  state: ConversationState;
  dispatch: React.Dispatch<Action>;
}

const ConversationContext = createContext<ConversationContextValue | null>(null);

export function ConversationProvider({
  children,
  initialTheme = 'system',
}: {
  children: React.ReactNode;
  initialTheme?: ThemeMode;
}) {
  const [state, dispatch] = useReducer(conversationReducer, {
    ...initialState,
    theme: initialTheme,
  });

  // Apply theme + RTL attributes on the document root. When theme is "system",
  // follow the OS and keep following it if the user flips light/dark.
  useEffect(() => {
    const root = document.documentElement;

    if (state.theme !== 'system') {
      root.setAttribute('data-theme', state.theme);
      return;
    }

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => root.setAttribute('data-theme', mq?.matches ? 'dark' : 'light');
    apply();
    if (!mq) return;
    // Safari <14 only has addListener/removeListener.
    if (mq.addEventListener) {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    mq.addListener(apply);
    return () => mq.removeListener(apply);
  }, [state.theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('dir', state.locale === 'ar' ? 'rtl' : 'ltr');
    root.setAttribute('lang', state.locale);
  }, [state.locale]);

  return createElement(
    ConversationContext.Provider,
    { value: { state, dispatch } },
    children,
  );
}

export function useConversation(): ConversationContextValue {
  const context = useContext(ConversationContext);
  if (!context) {
    return { state: initialState, dispatch: () => {} };
  }
  return context;
}
