import type Anthropic from '@anthropic-ai/sdk';
import { AgentTask } from '../agent/loop';
import type { AgentEvent } from '../agent/types';
import { BROWSER_TOOLS } from '../../shared/llm/tools';
import { complete } from '../../shared/llm/complete';
import type { Skill, SkillStep } from '../../shared/skills/registry';
import { requestApproval } from './approval';
import { createStaticSkillRuntime, scopeTools } from './runtime';

const NAV_TIMEOUT_MS = 15_000;

export type StepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped' | 'paused' | 'stopped';

export interface StepEvent {
  runId: string;
  conversationId: string;
  skillId: string;
  slug: string;
  name: string;
  stepId: string;
  stepIndex: number;
  totalSteps: number;
  stepType: SkillStep['type'];
  instruction: string;
  status: StepStatus;
  ms: number;
  note?: string;
}

export interface WorkflowResult {
  runId: string;
  status: 'done' | 'failed' | 'stopped' | 'locked';
  outputs: Record<string, unknown>;
  failedStep?: {
    id: string;
    index: number;
    error: string;
    instruction: string;
  };
}

export interface WorkflowDeps {
  openUrl?: (tabId: number, url: string, signal: AbortSignal) => Promise<void>;
  runAgentStep?: (opts: {
    skill: Skill;
    step: SkillStep;
    prompt: string;
    tabId: number | null;
    conversationId: string;
    signal: AbortSignal;
    retryHint?: string;
  }) => Promise<{ ok: boolean; text: string; proposedSelector?: string; error?: string }>;
  askModel?: (opts: {
    system: string;
    outputs: Record<string, unknown>;
    signal: AbortSignal;
    model?: string;
  }) => Promise<string>;
  askApproval?: (opts: {
    approvalId?: string;
    conversationId: string;
    runId: string;
    skillId: string;
    title: string;
    rows: string[][];
    signal: AbortSignal;
  }) => Promise<{ choice: 'approve' | 'skip' | 'stop' }>;
  resolveSkill?: (idOrSlug: string) => Promise<Skill | null>;
}

export async function defaultOpenUrl(tabId: number, url: string, signal: AbortSignal): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.update) {
    throw new Error('chrome.tabs unavailable');
  }
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(`Invalid URL for open step: ${url}`);
  }
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated?.removeListener(onUpdated);
      signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    };
    const onAbort = () => done(new Error('Aborted'));
    const onUpdated = (tid: number, info: { status?: string }) => {
      if (tid === tabId && info.status === 'complete') done();
    };
    const timer = setTimeout(() => done(new Error(`Navigation timeout (${NAV_TIMEOUT_MS}ms)`)), NAV_TIMEOUT_MS);
    signal.addEventListener('abort', onAbort, { once: true });
    chrome.tabs.onUpdated?.addListener(onUpdated);
    chrome.tabs.update(tabId, { url }).catch((err) => done(err instanceof Error ? err : new Error(String(err))));
  });
}

export async function defaultRunAgentStep(opts: {
  skill: Skill;
  step: SkillStep;
  prompt: string;
  tabId: number | null;
  conversationId: string;
  signal: AbortSignal;
  retryHint?: string;
}): Promise<{ ok: boolean; text: string; proposedSelector?: string; error?: string }> {
  const { skill, step, prompt, tabId, conversationId, signal, retryHint } = opts;
  const scoped = scopeTools(skill, BROWSER_TOOLS as unknown as Anthropic.Tool[]) as Anthropic.Tool[];
  const hintBlock = retryHint ? `\nRetry hint: ${retryHint}` : '';
  const targetBlock =
    step.target?.selector || step.target?.label
      ? `\nTarget hint: ${[step.target.label, step.target.selector].filter(Boolean).join(' · ')}`
      : '';
  const extractBlock =
    step.type === 'extract' && step.output
      ? `\nReturn ONLY valid JSON for "${step.output}" in your completion summary.`
      : '';

  let finalText = '';
  let taskSummary = '';
  let stepErr: string | undefined;
  const task = new AgentTask({
    taskId: `wf-step-${step.id}-${Date.now()}`,
    conversationId,
    initialPrompt: `${prompt}${targetBlock}${hintBlock}${extractBlock}`,
    systemPrompt: `You are executing one step of workflow "${skill.name}". Stay on this single step.${skill.instructions ? `\n\n${skill.instructions}` : ''}`,
    tools: scoped,
    skillRuntime: createStaticSkillRuntime(skill),
    activeTabId: tabId,
    maxSteps: 8,
    abortSignal: signal,
    skipInitialObservation: false,
    reflection: false,
    overlay: 'never',
    checkpoint: false,
    sink: (ev: AgentEvent) => {
      if (ev.type === 'tool_call' && ev.name === 'task_complete' && typeof ev.args?.summary === 'string') {
        taskSummary = ev.args.summary;
      }
      if (ev.type === 'done') finalText = ev.text;
      if (ev.type === 'error') stepErr = ev.error;
    },
  });
  await task.start();
  const outputText = finalText.trim() ? finalText : taskSummary;
  if (signal.aborted) return { ok: false, text: outputText, error: 'Stopped' };
  if (stepErr) return { ok: false, text: outputText, error: stepErr };
  return { ok: true, text: outputText };
}

export async function defaultAskModel(opts: {
  system: string;
  outputs: Record<string, unknown>;
  signal: AbortSignal;
  model?: string;
}): Promise<string> {
  const res = await complete({
    slot: 'chat',
    model: opts.model,
    system: opts.system,
    messages: [{ role: 'user', content: JSON.stringify(opts.outputs) }],
    maxTokens: 1024,
    signal: opts.signal,
  });
  return res.text;
}

export async function defaultAskApproval(opts: {
  approvalId?: string;
  conversationId: string;
  runId: string;
  skillId: string;
  title: string;
  rows: string[][];
  signal: AbortSignal;
}): Promise<{ choice: 'approve' | 'skip' | 'stop' }> {
  return requestApproval({
    approvalId: opts.approvalId,
    conversationId: opts.conversationId,
    runId: opts.runId,
    skillId: opts.skillId,
    toolName: 'workflow_approval',
    title: opts.title,
    fields: [],
    rows: opts.rows,
    allowRemember: false,
    signal: opts.signal,
  });
}

export function parseExtractOutput(text: string): unknown {
  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/```(?:json)?\s*([\s\S]+?)```/i);
  const candidate = jsonMatch ? jsonMatch[1].trim() : trimmed;
  if (candidate.startsWith('{') || candidate.startsWith('[')) {
    try {
      return JSON.parse(candidate);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function previewRows(outputs: Record<string, unknown>): string[][] {
  return Object.entries(outputs)
    .slice(0, 6)
    .map(([k, v]) => [k, (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 80)]);
}
