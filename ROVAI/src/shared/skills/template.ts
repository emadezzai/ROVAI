import { createScopedLogger } from '../logger';
import type { SkillArg, SkillStep } from './schema';

const log = createScopedLogger('skills/template');
const VAR_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
const MAX_VAR_CHARS = 8192;
const SENSITIVE_ACT_LABEL_RE = /\b(submit|send|pay|buy|delete|remove|place order)\b/i;
const SENSITIVE_ACT_TAG_RE = /(form|button\[type=["']?submit["']?\])/i;

export function extractTemplateVars(text: string | undefined): string[] {
  if (!text) return [];
  const found: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(VAR_RE.source, 'g');
  while ((m = re.exec(text)) !== null) {
    if (m[1]) found.push(m[1]);
  }
  return found;
}

export function renderStep(
  step: Pick<SkillStep, 'instruction' | 'target'>,
  vars: Record<string, unknown>,
): { instruction: string; url?: string } {
  const replaceText = (raw: string): string =>
    raw.replace(new RegExp(VAR_RE.source, 'g'), (_full, key: string) => {
      if (!(key in vars) || vars[key] === undefined) return '';
      const val = vars[key];
      const str = typeof val === 'string' ? val : JSON.stringify(val);
      return str.length > MAX_VAR_CHARS ? str.slice(0, MAX_VAR_CHARS) : str;
    });

  return {
    instruction: replaceText(step.instruction),
    ...(step.target?.url ? { url: replaceText(step.target.url) } : {}),
  };
}

export function findUnknownWorkflowVar(
  steps: SkillStep[],
  args: Pick<SkillArg, 'name'>[] = [],
): { stepIndex: number; variable: string } | null {
  const declared = new Set<string>(['input', ...args.map((a) => a.name)]);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const refs = [...extractTemplateVars(s.instruction), ...extractTemplateVars(s.target?.url)];
    for (const v of refs) {
      if (!declared.has(v)) {
        return { stepIndex: i, variable: v };
      }
    }
    if (s.output) declared.add(s.output);
  }
  return null;
}

export function isDestructiveActStep(step: SkillStep): boolean {
  if (step.type !== 'act') return false;
  const label = step.target?.label ?? '';
  const selector = step.target?.selector ?? '';
  return (
    SENSITIVE_ACT_TAG_RE.test(selector) ||
    SENSITIVE_ACT_LABEL_RE.test(label) ||
    SENSITIVE_ACT_LABEL_RE.test(step.instruction)
  );
}

/**
 * Normalizes saved workflow steps: ensures >=1 step, checks that all {{var}}
 * placeholders resolve to declared args or prior step outputs, and inserts an
 * explicit approval gate before sensitive act steps unless `noApproval === true`.
 */
export function prepareSavedWorkflowSteps(
  steps: SkillStep[],
  args: Pick<SkillArg, 'name'>[] = [],
): { ok: true; steps: SkillStep[]; insertedApprovals: number } | { ok: false; error: string } {
  if (steps.length === 0) {
    return { ok: false, error: 'Workflow skills require at least one step.' };
  }
  const unknown = findUnknownWorkflowVar(steps, args);
  if (unknown) {
    return {
      ok: false,
      error: `Unknown variable "{{${unknown.variable}}}" in step ${unknown.stepIndex + 1}. Declare it as a step output or input first.`,
    };
  }

  const normalized: SkillStep[] = [];
  let insertedApprovals = 0;
  for (const step of steps) {
    if (isDestructiveActStep(step)) {
      const prev = normalized[normalized.length - 1];
      if (step.noApproval === true) {
        log.warn(`Workflow act step "${step.id}" has noApproval=true override`, {
          instruction: step.instruction,
          label: step.target?.label,
        });
      } else if (!prev || prev.type !== 'approval') {
        normalized.push({
          id: `auto-approval-${step.id}`,
          type: 'approval',
          instruction: `Confirm before: ${step.instruction}`,
          onFail: 'stop',
        });
        insertedApprovals += 1;
      }
    }
    normalized.push(step);
  }

  if (normalized.length > 30) {
    return { ok: false, error: 'Workflow steps (including auto-inserted approvals) exceed maximum 30.' };
  }
  return { ok: true, steps: normalized, insertedApprovals };
}
