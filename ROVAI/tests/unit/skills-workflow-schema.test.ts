import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { saveSkill, listSkills, SkillValidationError } from '../../src/shared/skills/registry';
import { renderStep, prepareSavedWorkflowSteps } from '../../src/shared/skills/template';

function setupMockStorage() {
  (globalThis as Record<string, unknown>).chrome = {
    storage: {
      local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
    },
    runtime: { sendMessage: vi.fn(async () => {}) },
  };
}

describe('015 T-01 — workflow schema, template rendering, and save rules', () => {
  beforeEach(() => {
    setupMockStorage();
  });

  it('AC-05: rejects unknown {{var}} placeholders with SkillValidationError and leaves IDB unchanged', async () => {
    const before = await listSkills();
    await expect(
      saveSkill({
        slug: 'bad-var-wf',
        name: 'Bad Var Workflow',
        invocation: 'user',
        kind: 'workflow',
        instructions: '',
        steps: [
          {
            id: 's1',
            type: 'act',
            instruction: 'Search for {{missing_var}}',
            onFail: 'stop',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(SkillValidationError);
    const after = await listSkills();
    expect(after.map((s) => s.slug)).toEqual(before.map((s) => s.slug));
  });

  it('AC-06: auto-inserts explicit approval before submit/send/delete act steps; respects noApproval with warning', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const saved = await saveSkill({
      slug: 'reminder-wf',
      name: 'Reminder Workflow',
      invocation: 'user',
      kind: 'workflow',
      instructions: '',
      steps: [
        { id: 's1', type: 'open', instruction: 'https://app.test/invoices', onFail: 'stop' },
        { id: 's2', type: 'extract', instruction: 'Read overdue invoices', output: 'overdue_rows', onFail: 'stop' },
        {
          id: 's3',
          type: 'act',
          instruction: 'Send reminder email for {{overdue_rows}}',
          target: { selector: 'button[type=submit]', label: 'Send reminder' },
          onFail: 'stop',
        },
        {
          id: 's4',
          type: 'act',
          instruction: 'Delete archived draft',
          noApproval: true,
          onFail: 'stop',
        },
      ],
    });

    expect(saved.steps.map((s) => s.type)).toEqual(['open', 'extract', 'approval', 'act', 'act']);
    expect(saved.steps[2]?.id).toBe('auto-approval-s3');
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('truncates rendered variables at 8 KB and stringifies JSON objects', () => {
    const huge = 'x'.repeat(10_000);
    const out = renderStep(
      { instruction: 'Use {{payload}} and {{big}}' },
      { payload: { id: 42 }, big: huge },
    );
    expect(out.instruction).toContain('{"id":42}');
    expect(out.instruction.length).toBeLessThan(8300);

    const emptySteps = prepareSavedWorkflowSteps([], []);
    expect(emptySteps.ok).toBe(false);
  });
});
