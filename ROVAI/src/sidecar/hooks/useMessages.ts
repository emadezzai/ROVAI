import { useCallback } from 'react';
import { useConversation } from '../state/store';
import type { Message, Citation } from '../state/types';

export function useMessages() {
  const { state, dispatch } = useConversation();

  const addMessage = useCallback(
    (message: Message) => {
      dispatch({ type: 'ADD_MESSAGE', payload: message });
    },
    [dispatch],
  );

  const appendChunk = useCallback(
    (id: string, chunk: string) => {
      dispatch({ type: 'APPEND_TO_MESSAGE', payload: { id, chunk } });
    },
    [dispatch],
  );

  const completeMessage = useCallback(
    (id: string, content?: string, citations?: Citation[]) => {
      dispatch({ type: 'COMPLETE_MESSAGE', payload: { id, content, citations } });
    },
    [dispatch],
  );

  const clearMessages = useCallback(() => {
    dispatch({ type: 'CLEAR_MESSAGES' });
  }, [dispatch]);

  const setStreaming = useCallback(
    (isStreaming: boolean) => {
      dispatch({ type: 'SET_STREAMING', payload: isStreaming });
    },
    [dispatch],
  );

  const setError = useCallback(
    (error: string | null) => {
      dispatch({ type: 'SET_ERROR', payload: error });
    },
    [dispatch],
  );

  return {
    messages: state.messages,
    isStreaming: state.isStreaming,
    error: state.error,
    addMessage,
    appendChunk,
    completeMessage,
    clearMessages,
    setStreaming,
    setError,
  };
}
