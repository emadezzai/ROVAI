import { useCallback, useEffect } from 'react';
import type { Dispatch } from 'react';
import { MSG } from '../ipc';
import type { Action } from '../state/types';
import type { ResultRunItem } from '../components/ResultsView';

export function useResultsDeepLink(
  dispatch: Dispatch<Action>,
  setShowTasks: (open: boolean) => void,
  setTasksTab: (tab: 'tasks' | 'results') => void,
  setHighlightRunId: (id: string | null) => void,
) {
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.session) return;
    chrome.storage.session
      .get(['pendingOpenResultsRunId', 'skills.pendingApprovals'])
      .then((res) => {
        const pendingRunId = res?.pendingOpenResultsRunId as string | undefined;
        if (pendingRunId) {
          chrome.storage.session.remove('pendingOpenResultsRunId').catch(() => {});
          setHighlightRunId(pendingRunId);
          setTasksTab('results');
          setShowTasks(true);
        }
        const pendingAps = res?.['skills.pendingApprovals'] as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(pendingAps) && pendingAps.length > 0 && pendingAps[0]) {
          dispatch({ type: 'SET_SKILL_APPROVAL', payload: pendingAps[0] as never });
        }
      })
      .catch(() => {});

    const onRuntimeMsg = (msg: { type?: string; payload?: { openResults?: boolean; runId?: string } }) => {
      if (msg?.type === MSG.SKILL_RUN_STATE && msg.payload?.openResults) {
        if (msg.payload.runId) setHighlightRunId(msg.payload.runId);
        setTasksTab('results');
        setShowTasks(true);
      }
    };
    chrome.runtime?.onMessage?.addListener(onRuntimeMsg);
    return () => chrome.runtime?.onMessage?.removeListener(onRuntimeMsg);
  }, [dispatch, setShowTasks, setTasksTab, setHighlightRunId]);

  return useCallback(
    (run: ResultRunItem) => {
      setShowTasks(false);
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        void chrome.storage.session
          .get('skills.pendingApprovals')
          .then((res) => {
            const list =
              (res?.['skills.pendingApprovals'] as Array<{ runId?: string; approvalId?: string }> | undefined) ?? [];
            const found = list.find(
              (a) => a.runId === run.id || (run.approvalId && a.approvalId === run.approvalId),
            );
            if (found) {
              dispatch({ type: 'SET_SKILL_APPROVAL', payload: found as never });
            }
          })
          .catch(() => {});
      }
    },
    [dispatch, setShowTasks],
  );
}
