import { MSG } from '../../shared/ipc/types';
import { createScopedLogger } from '../../shared/logger';
import { getSkill, type Skill } from '../../shared/skills/registry';
import { renderStep } from '../../shared/skills/template';
import { validateOutput } from '../../shared/skills/output';
import { broadcast } from '../state';
import { checkRequirements } from './mcp-requirements';
import { finishRun, markScheduledRunWaitingApproval, recordRun, updateRun } from './runs';
import {
  defaultAskApproval,
  defaultAskModel,
  defaultOpenUrl,
  defaultRunAgentStep,
  parseExtractOutput,
  previewRows,
  type StepEvent,
  type WorkflowDeps,
  type WorkflowResult,
} from './workflow-steps';

export type { StepEvent, StepStatus, WorkflowDeps, WorkflowResult } from './workflow-steps';

const log = createScopedLogger('skills/workflow');
const STEP_TIMEOUT_MS = 60_000;
const MAX_NESTING_DEPTH = 2;
const WORKFLOW_SESSION_KEY = 'rovai.workflow.active';

export interface WorkflowRunHandle {
  runId: string;
  events: AsyncIterable<StepEvent>;
  done: Promise<WorkflowResult>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  retryFromFailed: () => void;
}

const activeRuns = new Map<string, WorkflowRunHandle>();

export function getWorkflowRun(runId: string): WorkflowRunHandle | undefined {
  return activeRuns.get(runId);
}

export function controlWorkflowRun(
  runId: string,
  action: 'pause' | 'resume' | 'stop' | 'retry',
): { ok: boolean; error?: string } {
  const run = activeRuns.get(runId);
  if (!run) return { ok: false, error: 'run-not-found' };
  if (action === 'pause') run.pause();
  else if (action === 'resume') run.resume();
  else if (action === 'stop') run.stop();
  else if (action === 'retry') run.retryFromFailed();
  return { ok: true };
}

export async function restoreInterruptedWorkflows(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return;
  try {
    const data = await chrome.storage.session.get(WORKFLOW_SESSION_KEY);
    const active = data?.[WORKFLOW_SESSION_KEY] as
      | {
          runId: string;
          conversationId: string;
          skillId: string;
          slug: string;
          name: string;
          stepIndex: number;
          totalSteps: number;
        }
      | undefined;
    if (active?.runId) {
      broadcast('sidecar', {
        type: MSG.SKILL_RUN_STATE,
        payload: { state: 'workflow_interrupted', ...active },
      });
      await chrome.storage.session.remove(WORKFLOW_SESSION_KEY).catch(() => {});
    }
  } catch {
    // ignore storage errors on boot
  }
}

function createAsyncQueue<T>() {
  const buf: T[] = [];
  const waiters: Array<(res: IteratorResult<T>) => void> = [];
  let closed = false;
  return {
    push(item: T) {
      if (closed) return;
      const w = waiters.shift();
      if (w) w({ value: item, done: false });
      else buf.push(item);
    },
    close() {
      closed = true;
      while (waiters.length > 0) {
        const w = waiters.shift()!;
        w({ value: undefined as unknown as T, done: true });
      }
    },
    iterable: {
      [Symbol.asyncIterator](): AsyncIterator<T> {
        return {
          next(): Promise<IteratorResult<T>> {
            if (buf.length > 0) return Promise.resolve({ value: buf.shift()!, done: false });
            if (closed) return Promise.resolve({ value: undefined as unknown as T, done: true });
            return new Promise((resolve) => waiters.push(resolve));
          },
        };
      },
    } as AsyncIterable<T>,
  };
}

export function runWorkflow(
  skill: Skill,
  opts: {
    runId?: string;
    scheduleId?: string;
    tabId: number | null;
    inputs?: Record<string, unknown>;
    signal?: AbortSignal;
    conversationId: string;
    trigger?: 'slash' | 'agent' | 'schedule';
    startAt?: number;
    depth?: number;
    retryFailedAsAgent?: boolean;
  },
  deps: WorkflowDeps = {},
): WorkflowRunHandle {
  const runId = opts.runId || `wf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const depth = opts.depth ?? 0;
  const q = createAsyncQueue<StepEvent>();

  let paused = false;
  let resumeWaiter: (() => void) | null = null;
  let stopped = Boolean(opts.signal?.aborted);
  const runAbort = new AbortController();
  let stepAbort: AbortController | null = null;
  const onParentAbort = () => handleStop();
  opts.signal?.addEventListener('abort', onParentAbort, { once: true });

  const waitIfPaused = async (): Promise<void> => {
    while (paused && !stopped) {
      await new Promise<void>((r) => {
        resumeWaiter = r;
      });
    }
  };

  function handleStop() {
    if (stopped) return;
    stopped = true;
    paused = false;
    resumeWaiter?.();
    resumeWaiter = null;
    stepAbort?.abort();
    runAbort.abort();
  }

  const done = (async (): Promise<WorkflowResult> => {
    if (depth === 0 && opts.trigger !== 'schedule') {
      await recordRun({ id: runId, skillId: skill.id, skillSlug: skill.slug, skillName: skill.name, conversationId: opts.conversationId, taskIds: [opts.conversationId, runId], inputs: opts.inputs, trigger: opts.trigger ?? 'slash', status: 'running' }).catch(() => {});
    }
    const outputs: Record<string, unknown> = { ...(opts.inputs ?? {}) };
    if (depth > MAX_NESTING_DEPTH) {
      q.close();
      return {
        runId,
        status: 'failed',
        outputs,
        failedStep: { id: 'root', index: 0, error: 'skill-invalid: max workflow nesting depth exceeded', instruction: skill.name },
      };
    }

    const reqCheck = checkRequirements(skill);
    if (!reqCheck.ok) {
      broadcast('sidecar', {
        type: MSG.SKILL_RUN_STATE,
        payload: {
          state: 'locked',
          conversationId: opts.conversationId,
          skillId: skill.id,
          slug: skill.slug,
          name: skill.name,
          missing: reqCheck.missing,
          signIn: reqCheck.signIn,
          drift: reqCheck.drift,
        },
      });
      q.close();
      return { runId, status: 'locked', outputs };
    }

    const openUrl = deps.openUrl ?? defaultOpenUrl;
    const runAgentStep = deps.runAgentStep ?? defaultRunAgentStep;
    const askModel = deps.askModel ?? defaultAskModel;
    const askApproval = deps.askApproval ?? defaultAskApproval;
    const resolveSkill = deps.resolveSkill ?? getSkill;

    const steps = skill.steps ?? [];
    const emitEvent = (ev: StepEvent, extra: Record<string, unknown> = {}) => {
      q.push(ev);
      if (depth === 0) {
        broadcast('sidecar', {
          type: MSG.SKILL_RUN_STATE,
          payload: {
            state: 'workflow_step',
            ...ev,
            steps: steps.map((s) => ({ id: s.id, type: s.type, instruction: s.instruction, onFail: s.onFail })),
            ...extra,
          },
        });
      }
    };

    const startIndex = Math.max(0, opts.startAt ?? 0);
    for (let i = startIndex; i < steps.length; i++) {
      await waitIfPaused();
      if (stopped) {
        if (depth === 0) {
          broadcast('sidecar', {
            type: MSG.SKILL_RUN_STATE,
            payload: { state: 'workflow_stopped', runId, conversationId: opts.conversationId, skillId: skill.id, outputs },
          });
        }
        q.close();
        return { runId, status: 'stopped', outputs };
      }

      const step = steps[i];
      const rendered = renderStep(step, outputs);
      const t0 = Date.now();
      emitEvent({
        runId,
        conversationId: opts.conversationId,
        skillId: skill.id,
        slug: skill.slug,
        name: skill.name,
        stepId: step.id,
        stepIndex: i,
        totalSteps: steps.length,
        stepType: step.type,
        instruction: rendered.instruction,
        status: 'running',
        ms: 0,
      });

      if (depth === 0 && typeof chrome !== 'undefined' && chrome.storage?.session) {
        await chrome.storage.session
          .set({
            [WORKFLOW_SESSION_KEY]: {
              runId,
              conversationId: opts.conversationId,
              skillId: skill.id,
              slug: skill.slug,
              name: skill.name,
              stepIndex: i,
              totalSteps: steps.length,
            },
          })
          .catch(() => {});
      }

      const perStep = new AbortController();
      stepAbort = perStep;
      const linkAbort = () => perStep.abort();
      runAbort.signal.addEventListener('abort', linkAbort, { once: true });
      const timer = setTimeout(() => perStep.abort(), STEP_TIMEOUT_MS);

      let note: string | undefined;
      let errMsg: string | undefined;

      try {
        if (step.type === 'open') {
          const url = rendered.url || rendered.instruction;
          if (opts.tabId == null) throw new Error('No active tab for open step');
          await openUrl(opts.tabId, url, perStep.signal);
        } else if (step.type === 'act' || step.type === 'extract') {
          const attempt = await runAgentStep({
            skill,
            step,
            prompt: rendered.instruction,
            tabId: opts.tabId,
            conversationId: opts.conversationId,
            signal: perStep.signal,
          });
          if (!attempt.ok) throw new Error(attempt.error || 'Step execution failed');
          if (attempt.proposedSelector) note = attempt.proposedSelector;
          if (step.type === 'extract' && step.output) {
            const parsed = parseExtractOutput(attempt.text);
            if (skill.output?.format === 'table' && skill.output.columns.length > 0) {
              const checked = validateOutput(skill.output, parsed);
              outputs[step.output] = checked.ok ? checked.rows : parsed;
            } else {
              outputs[step.output] = parsed;
            }
          } else if (step.output && attempt.text) outputs[step.output] = attempt.text;
        } else if (step.type === 'ask') {
          const text = await askModel({ system: rendered.instruction, outputs, signal: perStep.signal, model: skill.model });
          if (step.output) outputs[step.output] = text;
        } else if (step.type === 'approval') {
          clearTimeout(timer);
          const aprId = `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          if (opts.trigger === 'schedule') await markScheduledRunWaitingApproval(runId, aprId, skill.name, rendered.instruction).catch(() => {});
          const decision = await askApproval({
            approvalId: aprId,
            conversationId: opts.conversationId,
            runId,
            skillId: skill.id,
            title: rendered.instruction,
            rows: previewRows(outputs),
            signal: perStep.signal,
          });
          if (opts.trigger === 'schedule') await updateRun(runId, { status: 'running' }).catch(() => {});
          if (decision.choice === 'stop') {
            handleStop();
            break;
          }
          if (decision.choice === 'skip') throw new Error('User declined approval gate');
        } else if (step.type === 'skill') {
          if (!step.skillId) throw new Error('Missing nested skillId');
          const sub = await resolveSkill(step.skillId);
          if (!sub) throw new Error(`Nested skill not found: ${step.skillId}`);
          const subRes = await runWorkflow(
            sub,
            { tabId: opts.tabId, inputs: outputs, signal: perStep.signal, conversationId: opts.conversationId, trigger: opts.trigger, depth: depth + 1 },
            deps,
          ).done;
          if (subRes.status !== 'done') throw new Error(subRes.failedStep?.error || `Nested skill ${subRes.status}`);
          Object.assign(outputs, subRes.outputs);
        }
      } catch (err) {
        errMsg = err instanceof Error ? err.message : String(err);
      } finally {
        clearTimeout(timer);
        runAbort.signal.removeEventListener('abort', linkAbort);
        stepAbort = null;
      }

      if (stopped) {
        emitEvent({
          runId,
          conversationId: opts.conversationId,
          skillId: skill.id,
          slug: skill.slug,
          name: skill.name,
          stepId: step.id,
          stepIndex: i,
          totalSteps: steps.length,
          stepType: step.type,
          instruction: rendered.instruction,
          status: 'stopped',
          ms: Date.now() - t0,
        });
        break;
      }

      if (errMsg && (step.onFail === 'agent' || opts.retryFailedAsAgent) && (step.type === 'act' || step.type === 'extract')) {
        const retryAbort = new AbortController();
        stepAbort = retryAbort;
        const retryTimer = setTimeout(() => retryAbort.abort(), STEP_TIMEOUT_MS);
        try {
          const retryRes = await runAgentStep({
            skill,
            step,
            prompt: rendered.instruction,
            tabId: opts.tabId,
            conversationId: opts.conversationId,
            signal: retryAbort.signal,
            retryHint: `Target moved, find it (${step.target?.selector || step.target?.label || ''})`,
          });
          if (retryRes.ok) {
            errMsg = undefined;
            note = retryRes.proposedSelector ? `Proposed selector: ${retryRes.proposedSelector}` : 'Located via agent retry';
            if (step.type === 'extract' && step.output) outputs[step.output] = parseExtractOutput(retryRes.text);
          } else if (retryRes.error) {
            errMsg = retryRes.error;
          }
        } finally {
          clearTimeout(retryTimer);
          stepAbort = null;
        }
      }

      if (errMsg) {
        const ms = Date.now() - t0;
        if (step.onFail === 'skip' && step.type !== 'approval') {
          emitEvent({
            runId,
            conversationId: opts.conversationId,
            skillId: skill.id,
            slug: skill.slug,
            name: skill.name,
            stepId: step.id,
            stepIndex: i,
            totalSteps: steps.length,
            stepType: step.type,
            instruction: rendered.instruction,
            status: 'skipped',
            ms,
            note: errMsg,
          });
          continue;
        }
        const failedStep = { id: step.id, index: i, error: errMsg, instruction: rendered.instruction };
        emitEvent(
          {
            runId,
            conversationId: opts.conversationId,
            skillId: skill.id,
            slug: skill.slug,
            name: skill.name,
            stepId: step.id,
            stepIndex: i,
            totalSteps: steps.length,
            stepType: step.type,
            instruction: rendered.instruction,
            status: 'failed',
            ms,
            note: errMsg,
          },
          { state: 'workflow_failed', failedStep, outputs },
        );
        q.close();
        return { runId, status: 'failed', outputs, failedStep };
      }

      emitEvent({
        runId,
        conversationId: opts.conversationId,
        skillId: skill.id,
        slug: skill.slug,
        name: skill.name,
        stepId: step.id,
        stepIndex: i,
        totalSteps: steps.length,
        stepType: step.type,
        instruction: rendered.instruction,
        status: 'done',
        ms: Date.now() - t0,
        ...(note ? { note } : {}),
      });
    }

    if (depth === 0 && typeof chrome !== 'undefined' && chrome.storage?.session) {
      await chrome.storage.session.remove(WORKFLOW_SESSION_KEY).catch(() => {});
    }
    opts.signal?.removeEventListener('abort', onParentAbort);

    if (stopped) {
      if (depth === 0) {
        broadcast('sidecar', {
          type: MSG.SKILL_RUN_STATE,
          payload: { state: 'workflow_stopped', runId, conversationId: opts.conversationId, skillId: skill.id, outputs },
        });
      }
      q.close();
      return { runId, status: 'stopped', outputs };
    }

    if (depth === 0) {
      broadcast('sidecar', {
        type: MSG.SKILL_RUN_STATE,
        payload: { state: 'workflow_done', runId, conversationId: opts.conversationId, skillId: skill.id, outputs },
      });
    }
    q.close();
    return { runId, status: 'done', outputs };
  })()
    .then(async (res) => {
      if (depth === 0 && opts.trigger !== 'schedule') {
        const st = res.status === 'done' ? 'done' : res.status === 'stopped' ? 'stopped' : 'error';
        await finishRun(runId, { status: st, error: res.failedStep?.error, outputPreview: JSON.stringify(res.outputs).slice(0, 2048), outputs: res.outputs }).catch(() => {});
      }
      return res;
    })
    .finally(() => {
      if (depth === 0) activeRuns.delete(runId);
    });

  const handle: WorkflowRunHandle = {
    runId,
    events: q.iterable,
    done,
    pause() {
      paused = true;
      if (depth === 0) {
        broadcast('sidecar', {
          type: MSG.SKILL_RUN_STATE,
          payload: { state: 'workflow_paused', runId, conversationId: opts.conversationId, skillId: skill.id },
        });
      }
    },
    resume() {
      paused = false;
      resumeWaiter?.();
      resumeWaiter = null;
    },
    stop: handleStop,
    retryFromFailed() {
      log.debug('retryFromFailed handled via re-launch with startAt');
    },
  };
  if (depth === 0) activeRuns.set(runId, handle);
  return handle;
}
