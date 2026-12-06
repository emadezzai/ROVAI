import { useEffect, useCallback } from 'react';
import { useConversation } from '../state/store';
import { MSG } from '../../shared/ipc/types';
import type { SelectionContext } from '../state/types';

export function useSelection() {
  const { state, dispatch } = useConversation();

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.onMessage) {
      return;
    }

    const listener = (msg: { type: string; payload?: { selection?: SelectionContext }; selection?: SelectionContext }) => {
      if (msg.type === MSG.USER_SELECTION_CAPTURED) {
        // The content script sends { payload: { selection } }; older paths use
        // a flat payload or a top-level `selection`.
        const sel = (msg.payload?.selection ?? msg.selection ?? msg.payload) as SelectionContext | undefined;
        if (sel && sel.text) {
          dispatch({
            type: 'SET_SELECTION',
            payload: { text: sel.text, url: sel.url, title: sel.title },
          });
        }
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => {
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, [dispatch]);

  const setSelection = useCallback(
    (selection: SelectionContext | null) => {
      dispatch({ type: 'SET_SELECTION', payload: selection });
    },
    [dispatch],
  );

  const clearSelection = useCallback(() => {
    dispatch({ type: 'SET_SELECTION', payload: null });
  }, [dispatch]);

  return {
    selection: state.selection,
    setSelection,
    clearSelection,
  };
}
