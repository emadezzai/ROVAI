import type { Dispatch, MutableRefObject } from 'react';
import { MSG } from '../ipc';
import type {
  Action,
  ApprovalCardState,
  RecorderState,
  SkillLockState,
  SkillOutputPart,
  WorkflowRunState,
  WorkflowStepView,
} from '../state/types';

export function reduceSkillRunState(
  p: Record<string, unknown> | undefined,
  dispatch: Dispatch<Action>,
  workflowRunsRef: MutableRefObject<Map<string, WorkflowRunState>>,
): void {
  if (!p) return;
  if (p.openResults) return;
  const st = String(p.state || '');
  if (st === 'locked' && typeof p.skillId === 'string') {
    dispatch({
      type: 'SET_SKILL_LOCK',
      payload: {
        skillId: p.skillId,
        slug: String(p.slug || ''),
        name: String(p.name || p.slug || 'Skill'),
        missing: (p.missing as SkillLockState['missing']) ?? [],
        signIn: (p.signIn as string[]) ?? [],
        drift: (p.drift as SkillLockState['drift']) ?? [],
      },
    });
    dispatch({ type: 'SET_STREAMING', payload: false });
    return;
  }

  if (!st.startsWith('workflow_')) {
    dispatch({ type: 'SET_SKILL_LOCK', payload: null });
    return;
  }

  const runId = String(p.runId || '');
  if (!runId) return;
  const prev = workflowRunsRef.current.get(runId);
  const rawSteps = (p.steps as Array<{ id: string; type: WorkflowStepView['type']; instruction: string }>) ?? [];
  const steps: WorkflowStepView[] =
    prev?.steps.length
      ? prev.steps.map((s) => ({ ...s }))
      : rawSteps.map((s) => ({ id: s.id, type: s.type, instruction: s.instruction, status: 'pending' }));

  if (typeof p.stepIndex === 'number' && steps[p.stepIndex]) {
    steps[p.stepIndex] = {
      ...steps[p.stepIndex],
      instruction: typeof p.instruction === 'string' ? p.instruction : steps[p.stepIndex].instruction,
      status: (p.status as WorkflowStepView['status']) || steps[p.stepIndex].status,
      ms: typeof p.ms === 'number' ? p.ms : steps[p.stepIndex].ms,
      note: typeof p.note === 'string' ? p.note : steps[p.stepIndex].note,
    };
  }

  let status: WorkflowRunState['status'] = prev?.status ?? 'running';
  if (st === 'workflow_done') status = 'done';
  else if (st === 'workflow_failed') status = 'failed';
  else if (st === 'workflow_stopped') {
    status = 'stopped';
    dispatch({ type: 'SET_SKILL_APPROVAL', payload: null });
  } else if (st === 'workflow_paused') status = 'paused';
  else if (st === 'workflow_interrupted') status = 'interrupted';
  else if (st === 'workflow_step') status = 'running';

  const next: WorkflowRunState = {
    runId,
    conversationId: String(p.conversationId || prev?.conversationId || ''),
    skillId: String(p.skillId || prev?.skillId || ''),
    slug: String(p.slug || prev?.slug || ''),
    name: String(p.name || prev?.name || 'Workflow'),
    status,
    steps,
    failedStep: (p.failedStep as WorkflowRunState['failedStep']) ?? prev?.failedStep,
    interruptedStepIndex:
      typeof p.stepIndex === 'number' && st === 'workflow_interrupted'
        ? p.stepIndex
        : prev?.interruptedStepIndex,
  };
  workflowRunsRef.current.set(runId, next);
  dispatch({ type: 'SET_WORKFLOW_RUN', payload: next });
}

export function handleSkillStreamEvent(
  msg: Record<string, unknown>,
  dispatch: Dispatch<Action>,
  conversationIdRef: MutableRefObject<string | null>,
  workflowRunsRef: MutableRefObject<Map<string, WorkflowRunState>>,
): boolean {
  if (msg.type === MSG.SKILL_APPROVAL_REQUEST) {
    dispatch({ type: 'SET_SKILL_APPROVAL', payload: msg.payload as ApprovalCardState });
    return true;
  }
  if (msg.type === MSG.SKILL_RUN_STATE) {
    reduceSkillRunState(msg.payload as Record<string, unknown> | undefined, dispatch, workflowRunsRef);
    return true;
  }
  if (msg.type === MSG.RECORDER_EVENT) {
    dispatch({ type: 'SET_RECORDER_STATE', payload: (msg.payload as RecorderState | null) ?? null });
    return true;
  }
  if (msg.type === MSG.SKILL_OUTPUT) {
    const p = msg.payload as SkillOutputPart | undefined;
    if (p && (!p.conversationId || p.conversationId === conversationIdRef.current)) {
      dispatch({ type: 'SET_MESSAGE_SKILL_OUTPUT', payload: p });
    }
    return true;
  }
  return false;
}
