import React, { type Dispatch } from 'react';
import { sendToSW, MSG } from '../ipc';
import type { Action, ConversationState } from '../state/types';
import { ApprovalCard } from './AgentQuestion';
import { SkillLockCard } from './SkillLockCard';
import { SkillRunView } from './SkillRunView';
import { RecorderPanel } from './RecorderPanel';
import type { SendFn } from '../hooks/useStudyBridge';

export interface SkillPanelsProps {
  state: ConversationState;
  dispatch: Dispatch<Action>;
  lastQuestion: string;
  onSend: SendFn;
}

export const SkillPanels: React.FC<SkillPanelsProps> = ({
  state,
  dispatch,
  lastQuestion,
  onSend,
}) => {
  return (
    <>
      {state.workflowRun && (
        <SkillRunView
          run={state.workflowRun}
          onPauseToggle={(runId, paused) => {
            void sendToSW({
              type: MSG.WORKFLOW_RUN_CONTROL,
              payload: { runId, action: paused ? 'resume' : 'pause' },
            }).catch(() => {});
          }}
          onStop={(runId) => {
            void sendToSW({
              type: MSG.WORKFLOW_RUN_CONTROL,
              payload: { runId, action: 'stop' },
            }).catch(() => {});
          }}
          onRetry={(run, mode) => {
            const startAt =
              mode === 'resume'
                ? run.interruptedStepIndex ?? 0
                : run.failedStep?.index ?? 0;
            const prompt = lastQuestion || `/${run.slug}`;
            void onSend(prompt, {
              skillId: run.skillId,
              workflowStartAt: startAt,
              workflowRetryAgent: mode === 'agent',
            });
          }}
          onShowMe={() => {
            if (state.activeTabId != null) {
              void sendToSW({
                type: MSG.RECORDER_START,
                payload: { tabId: state.activeTabId, singleStepOnly: true },
              }).catch(() => {});
            }
          }}
          onDismiss={() => dispatch({ type: 'SET_WORKFLOW_RUN', payload: null })}
        />
      )}
      {state.recorder && (
        <RecorderPanel
          recorder={state.recorder}
          onStop={() => {
            void sendToSW({
              type: MSG.RECORDER_STOP,
              payload: { tabId: state.recorder?.tabId ?? state.activeTabId ?? undefined },
            }).catch(() => {});
          }}
          onDismiss={() => dispatch({ type: 'SET_RECORDER_STATE', payload: null })}
        />
      )}
      {state.skillLock && (
        <SkillLockCard
          lock={state.skillLock}
          onConnect={(catalogId) => {
            const base = `${chrome.runtime?.getURL?.('src/options/options.html') || 'options.html'}#mcp`;
            const url = catalogId ? `${base}?catalog=${encodeURIComponent(catalogId)}` : base;
            chrome.tabs?.create?.({ url, active: true }).catch(() => {});
          }}
          onRerun={(skillId) => {
            dispatch({ type: 'SET_SKILL_LOCK', payload: null });
            void onSend(lastQuestion || '/', { skillId });
          }}
          onDismiss={() => dispatch({ type: 'SET_SKILL_LOCK', payload: null })}
        />
      )}
      {state.pendingApproval && (
        <ApprovalCard
          approval={state.pendingApproval}
          locale={state.locale}
          onRespond={(approvalId, decision) => {
            dispatch({ type: 'SET_SKILL_APPROVAL', payload: null });
            void sendToSW({ type: MSG.SKILL_APPROVAL_RESPONSE, payload: { approvalId, decision } }).catch(() => {});
          }}
        />
      )}
    </>
  );
};
